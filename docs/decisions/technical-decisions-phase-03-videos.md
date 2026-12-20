---
scope_type: phase
related_phases: [3]
status: decided
date: 2026-12-20
scope_description: "Upload multipart, processamento assíncrono e entrega de vídeos no backend."
---

# Technical Decisions — Phase 03: Upload e Processamento de Vídeos

A [Fase 03](../project-plan.md#fase-03--upload-e-processamento-de-vídeos) define as capacidades. O [diagrama C4](../diagrams/software-arch.mermaid) define S3/MinIO, fila e worker como componentes da arquitetura. O frontend segue o escopo das Fases 01–02.

## TD-01: Fila de processamento

**Capability** — processamento em segundo plano, com retries.

| Opção | Vantagem | Custo |
| --- | --- | --- |
| BullMQ + Redis | Job com ID determinístico, retry com backoff, detecção de stalled jobs e integração direta com Node.js. | Um serviço com persistência própria e reconciliação com o PostgreSQL. |
| RabbitMQ | Confirmação de publicação e de consumo, prefetch e suporte a vários consumidores. | Configuração de filas de retry, dead lettering e reconciliação entre banco e broker. |
| pg-boss | Usa o PostgreSQL existente e admite enfileiramento no contexto transacional do banco. | Divide banco e recursos com a aplicação e não fornece o serviço de fila separado previsto na entrega. |

**Recomendação e decisão** — BullMQ + Redis com AOF e política `noeviction`, consumo independente e concorrência 1 por worker. O PostgreSQL registra o trabalho pendente no próprio estado do vídeo. O worker reconcilia registros `processing` com jobs identificados pelo UUID do vídeo. Isso recupera upload confirmado durante queda do Redis e evita fila duplicada entre reconciliações concorrentes.

Referências — [BullMQ Job IDs](https://github.com/taskforcesh/bullmq/blob/master/docs/gitbook/guide/jobs/job-ids.md), [RabbitMQ](https://www.rabbitmq.com/docs/confirms), [pg-boss](https://github.com/timgit/pg-boss), [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/).

## TD-02: Upload direto ao object storage

**Capability** — upload até 10 GB e pré-cadastro como rascunho.

| Opção | Vantagem | Custo |
| --- | --- | --- |
| Proxy de upload na API | O servidor controla a transferência em um único endpoint. | Cada transferência ocupa as conexões e a banda do NestJS durante todo o upload. |
| PUT direto com URL pré-assinada | API fora do tráfego de dados. | Limite de uma operação PUT abaixo de 10 GB e retransmissão integral. |
| Multipart direto com URLs pré-assinadas | Retransmissão por parte, paralelismo e confirmação mediada pelo backend. | Cliente divide o arquivo e a API gerencia a sessão. |

**Recomendação e decisão** — multipart S3/MinIO em bucket privado, com chaves geradas pela API e separadas em `originals/` e `thumbnails/`. Limite de 10 GiB (10.737.418.240 bytes), partes de 64 MiB, inclusive com uma parte para arquivos menores. A API cria o rascunho, assina o PUT de cada parte com tamanho esperado e usa `ListParts` para validar tamanhos, números e ETags antes da montagem. A confirmação usa lock por vídeo e `HeadObject` para recuperar a montagem concluída quando a gravação no banco falhar. URLs de partes duram até 15 minutos dentro de uma sessão de 24 horas. Abandono é tratado pelo worker para rascunhos expirados.

Referência — [AWS S3 multipart](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html).

## TD-03: Processamento e thumbnail

**Capability** — extração de duração e metadados, thumbnail automática.

| Opção | Vantagem | Custo |
| --- | --- | --- |
| FFmpeg no processo HTTP | Acesso direto aos serviços da API. | O consumo de CPU e disco concorre com as requisições. |
| FFmpeg e ffprobe em um worker Compose | Isola o trabalho da API e pode ser escalado independentemente. | Exige container e disco temporário dimensionado por job. |
| Serviço de mídia gerenciado | Transcodificação e escalabilidade gerenciadas. | Dependência externa para testar e executar a fase localmente. |

**Recomendação e decisão** — worker separado, download para disco em fluxo, ffprobe em JSON e FFmpeg para um JPEG do primeiro frame de vídeo com largura de até 640 px. Guarde duração em milissegundos, contêiner, codecs e dimensões. Para entregar os formatos reproduzíveis sem transcodificação, aceite MP4 com H.264 e áudio AAC quando presente, ou WebM com VP8/VP9 e áudio Opus/Vorbis quando presente. Arquivo ilegível ou fora desse perfil termina em erro. Use subprocessos sem shell, limites de tempo e demuxers e protocolos locais permitidos.

Referências — [ffprobe](https://ffmpeg.org/ffprobe.html), [FFmpeg](https://ffmpeg.org/ffmpeg.html).

## TD-04: URL única, streaming e download

**Capability** — identidade estável e acesso ao vídeo pronto.

| Opção | Vantagem | Custo |
| --- | --- | --- |
| Slug por título | URL descritiva. | Exige resolver colisões e definir efeitos de renomeação. |
| UUID + GET S3 pré-assinado | Identidade estável, bucket privado e Range nativo do storage. | Cliente segue redirecionamento e renova URLs expiradas pela API. |
| HLS/DASH | Bitrate adaptativo e formatos de streaming dedicados. | Transcodificação, manifestos e múltiplos objetos por vídeo. |

**Recomendação e decisão** — UUID primário como URL estável e redirecionamento temporário para o GET no storage. Stream usa Range nativo e responde 206 no storage, download usa `Content-Disposition: attachment`. URLs de leitura duram 15 minutos. Nesta fase o dono autentica a consulta, thumbnail, streaming e download. O fluxo de visibilidade e publicação está na Fase 04 e o acesso anônimo na Fase 05.

Referências — [RFC 9110, Range Requests](https://www.rfc-editor.org/rfc/rfc9110.html#name-range-requests), [S3 GetObject](https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html).

## TD-05: Estados, retries e recuperação

**Capability** — ciclo de status persistido e confirmação repetível.

| Opção | Vantagem | Custo |
| --- | --- | --- |
| Atualizar DB e enfileirar diretamente na requisição | Implementação curta com broker disponível. | Queda entre as escritas pode deixar trabalho pendente sem job. |
| Outbox em tabela separada | Registro genérico com auditoria de publicação. | Nova tabela e protocolo de entrega para um único tipo de trabalho. |
| Estado processing como registro durável | Transição e intenção no mesmo commit, com job derivado por UUID. | Worker precisa reconciliar com o broker e proteger transições finais. |

**Recomendação e decisão** — `draft → processing → ready/error`. Rascunho expirado vai a `error` após abortar a sessão. Um vídeo montado antes de uma falha de commit pode ser recuperado por nova confirmação ou reconciliação no vencimento. BullMQ executa até 3 tentativas com backoff exponencial; falha de mídia conhecida termina imediatamente. O reconciliador converte jobs esgotados em erro persistido. Atualizações do worker são condicionadas a `processing`; a chave fixa da thumbnail torna retries repetíveis.

## Decisions Summary

| ID | Decisão |
| --- | --- |
| TD-01 | BullMQ e Redis durável com reconciliação no worker |
| TD-02 | Multipart privado direto no S3/MinIO |
| TD-03 | FFmpeg e ffprobe isolados no worker |
| TD-04 | UUID, GET pré-assinado, Range e attachment |
| TD-05 | Estado persistido e transições condicionais |
