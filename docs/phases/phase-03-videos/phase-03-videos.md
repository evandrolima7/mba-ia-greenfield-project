---
kind: phase
name: phase-03-videos
---

# Phase 03 — Upload e Processamento de Vídeos

## Objective

Entregar a API, o worker de mídia e a infraestrutura necessários para receber vídeos direto no storage e disponibilizá-los para reprodução e download. Usar [context.md](context.md), [validation.md](validation.md) e [library-refs.md](library-refs.md) como entradas.

## Step Implementations

### SI-03.1 — Infraestrutura e configuração

- **Technical actions** — fixe AWS SDK, BullMQ e ioredis no manifesto e lockfile. Adicione config Joi e endpoints separados de S3 interno e de assinatura. Adicione MinIO, Redis persistente e inicialização do bucket privado ao Compose. Prepare imagens Node e FFmpeg e configure a startup para executar migrations antes da API e do worker.
- **Acceptance criteria** — Compose válido, PostgreSQL e Redis prontos, MinIO acessível e bucket privado, API sobe após inicialização; TypeScript compila.
- **Decisões** — TD-01, TD-02, TD-03.

### SI-03.2 — Modelo e upload multipart

- **Technical actions** — implemente entidade, migration com FK para `channels`, repositório, configuração no `AppModule` e rotas de criação, partes, confirmação e consulta. Valide partes reais e serialize confirmação e expiração com lock. Exponha status e metadados sem IDs de upload ou chaves privadas.
- **Acceptance criteria** — migration aplica/reverte, rascunho pertence ao dono, limite e tamanhos corretos, multipart real, confirmação repetível e invisibilidade entre canais.
- **Decisões** — TD-02, TD-05.

### SI-03.3 — Fila e processamento

- **Technical actions** — execute um processo Nest sem servidor HTTP, publique jobs a partir de `processing`, consuma com BullMQ e reconcilie falhas finais e rascunhos expirados. Use ffprobe e FFmpeg sobre arquivo temporário com limpeza em `finally`, grave JPEG e finalize com atualização condicional.
- **Acceptance criteria** — um upload válido chega a `ready` com dados e thumbnail; arquivo inválido chega a `error`; reconciliação retoma uma confirmação ou job pendente.
- **Decisões** — TD-01, TD-03, TD-05.

### SI-03.4 — Entrega do vídeo e fechamento

- **Technical actions** — adicione redirecionamentos protegidos para stream, download e thumbnail. Exporte OpenAPI, documente a execução e valide o fluxo completo no Compose.
- **Acceptance criteria** — URL estável, Range retorna 206 e download retorna attachment. Unit, integração, e2e, TypeScript e lint passam.
- **Decisões** — TD-04.

## Technical Specifications

### Data Model

| Coluna de `videos` | Definição |
| --- | --- |
| `id`, `channel_id` | UUID primário também usado na URL, UUID FK indexado para `channels.id` |
| `title`, `content_type` | varchar(200), varchar(32) |
| `size_bytes`, `duration_ms` | bigint de 1 a 10.737.418.240, bigint anulável |
| `status` | enum `draft`, `processing`, `ready`, `error`; índice status + id |
| `object_key`, `thumbnail_key` | `originals/{id}` único, `thumbnails/{id}.jpg` após sucesso |
| `upload_id`, `upload_expires_at` | ID multipart anulável, validade de 24 h com fuso; índice de expiração para rascunhos |
| `metadata`, `error_code` | JSONB com formato, dimensões, codecs de vídeo e áudio, ou erro público no caso terminal |
| `created_at`, `updated_at` | timestamps com fuso |

### API Contracts

| Endpoint | Request | Sucesso |
| --- | --- | --- |
| POST `/videos` | JSON `title`, `contentType` (`video/mp4`, `video/webm`), `sizeBytes` | 201 com vídeo e `upload: { partSize, partCount, expiresAt }` |
| POST `/videos/:id/upload/parts` | JSON `{ partNumbers: number[] }`, números únicos de 1 ao total | 200 `{ parts: [{ partNumber, sizeBytes, url }] }`; PUT com conteúdo da parte e tamanho exato |
| POST `/videos/:id/upload/complete` | Sem corpo; o servidor consulta as partes e ETags | 200 com vídeo em `processing` ou estado atual de uma confirmação anterior |
| GET `/videos/:id` | UUID | 200 com `id, title, status, contentType, sizeBytes, durationMs, metadata, errorCode, createdAt` e `upload` enquanto rascunho |
| GET `/videos/:id/stream` | Range opcional ao seguir o redirecionamento | 307 com Location, storage devolve 200, 206 ou 416 |
| GET `/videos/:id/download` | UUID | 307 com Location, storage entrega original como attachment |
| GET `/videos/:id/thumbnail` | UUID | 307 com Location, storage entrega JPEG |

Todos os endpoints recebem JWT Bearer e respostas têm `Cache-Control: no-store`. O objeto recebe o `Content-Type` aprovado, e o nome de download deriva do UUID e extensão. O tamanho máximo requer 160 partes. A última parte pode ser menor. O TTL da assinatura de parte é limitado pelo vencimento da sessão. `GET` assinado do storage vale 15 minutos. Limite de requisições herdado do guard de throttling.

### Authorization Matrix

| Operação | Anônimo | Autenticado sem canal/dono | Dono |
| --- | --- | --- | --- |
| Criar | 401 | 404 se canal ausente | 201 |
| Assinar, confirmar, consultar | 401 | 404 | Permitido conforme status |
| Stream, download, thumbnail | 401 | 404 | Permitido em `ready` |

### Error Catalog

| HTTP | Código | Condição |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` ou erro de pipe | DTO, UUID ou limite inválido |
| 400 | `VIDEO_INVALID_PART` | Parte assinada acima do total previsto |
| 401 | `UNAUTHORIZED` | Guard JWT |
| 404 | `VIDEO_NOT_FOUND`, `VIDEO_CHANNEL_NOT_FOUND` | Vídeo invisível ou canal ausente |
| 409 | `VIDEO_UPLOAD_INCOMPLETE` | Partes ausentes ou tamanhos divergentes |
| 409 | `VIDEO_UPLOAD_EXPIRED`, `VIDEO_UPLOAD_CLOSED` | Sessão expirada ou encerrada |
| 409 | `VIDEO_NOT_READY` | Mídia indisponível no estado atual |
| 429 | Resposta do throttler | Excesso de requisições |
| 503 | `VIDEO_STORAGE_UNAVAILABLE` | Erro operacional de storage |

Erros persistidos são `INVALID_VIDEO`, `PROCESSING_FAILED` e `UPLOAD_EXPIRED`. Detalhes de subprocessos e credenciais ficam fora do contrato público.

### Events/Messages

- Fila `video-processing`, job `process-video`, payload `{ videoId: string }`, `jobId = videoId`. A API confirma a intenção ao gravar `processing`, e o worker reconcilia em lotes de UUID e publica automaticamente.
- Worker recarrega a linha, processa apenas `processing` e grava `ready` após salvar a thumbnail. A atualização terminal usa condição pelo status; entrega repetida de job terminal é inócua.
- Três tentativas com backoff exponencial inicial de 1 s e detecção de stalled jobs. O reconciliador se encarrega de falhas terminais do BullMQ e retém jobs falhos até a transição terminal.
- Rascunhos expirados são reconciliados sob lock, com prioridade para um original íntegro já montado. Caso contrário, o abort multipart libera as partes e o estado vira `error`.

## Dependency Map

```text
Fases 01 e 02 → SI-03.1 → SI-03.2 → SI-03.3 → SI-03.4
                           └─────────────────→ SI-03.4
```

## Deliverables

| Entregável | SIs | Verificação |
| --- | --- | --- |
| Upload até 10 GiB sem corpo de vídeo na API | 03.1, 03.2 | Limites, multipart real, assinatura por parte, montagem e confirmação repetível |
| Processamento automático com thumbnail | 03.3 | PostgreSQL, Redis, MinIO e FFmpeg reais |
| UUID estável, Range e download | 03.2, 03.4 | E2E de redirecionamento, mídia parcial e attachment |
| Artefatos, instruções e DoD | 03.4 | Documentos da fase, OpenAPI, testes e comandos gravados no progresso |
