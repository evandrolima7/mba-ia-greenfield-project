---
kind: phase
name: phase-03-videos
sources_revision: 8459b2f
---

# phase-03-videos — Context

## Scope

- **Fase** — Upload e Processamento de Vídeos, conforme [project-plan.md](../../project-plan.md#fase-03--upload-e-processamento-de-vídeos).
- **Subprojeto** — `nestjs-project/`. Continuar a API, migrations e ambiente Docker.
- **Capacidades** — pré-cadastro, upload de até 10 GiB, object storage, processamento em fila, metadados, thumbnail, URL única, streaming por Range e download.
- **Trabalho diferido** — UI, edição, visibilidade, publicação e acesso anônimo, conforme Fases 04 e 05.

## Decisions Index

| Fonte | Uso |
| --- | --- |
| [Decisões Phase 03](../../decisions/technical-decisions-phase-03-videos.md) | TD-01 a TD-05 |
| [Decisões Phase 02](../../decisions/technical-decisions-phase-02-auth.md) | Guard JWT, criação de canal, DTOs, erros e throttling |
| [Diagrama C4](../../diagrams/software-arch.mermaid) | Limites entre API, storage, fila e worker |

## Capability Coverage

| Capacidade | Decisão | Dependência |
| --- | --- | --- |
| Rascunho e upload multipart | TD-02, TD-05 | Channel e guard JWT da Fase 02, bucket MinIO e tabela videos |
| Processamento e thumbnail | TD-01, TD-03, TD-05 | Original confirmado, Redis, FFmpeg e ffprobe |
| URL, streaming e download | TD-04 | Vídeo pronto, propriedade do canal e endpoint de storage alcançável pelo cliente |

## Decisions Detail

- **TD-01** — BullMQ + Redis em serviço Compose, com reconciliação de `processing` por UUID.
- **TD-02** — Bucket privado, multipart de 64 MiB, teto de 10 GiB e verificação das partes no storage.
- **TD-03** — Worker lê o objeto com backpressure, usa ffprobe/FFmpeg locais e grava JPEG e metadados.
- **TD-04** — UUID estável e redirecionamentos GET pré-assinados pós-autorização, com Range ou attachment no storage.
- **TD-05** — O estado persistido garante a retomada da publicação do job. Locks de linha serializam confirmações. Status terminais são condicionais.

## Resoluções da validação

- Um rascunho vencido com original montado do tamanho esperado transita para `processing`. Caso contrário o worker aborta a sessão e grava erro de expiração.
- Um serviço Compose de inicialização prepara o schema e verifica o bucket antes de liberar API e worker. MinIO usa a imagem da release construída pela Coolify e fixada por digest, pois as imagens upstream foram retiradas.
- As APIs, versões alvo e diferenças no índice Context7 estão em [library-refs.md](library-refs.md).

## Inherited Decisions Detail

- `JwtAuthGuard` global obtém o `sub`; `Channel.user_id` identifica o dono.
- `ValidationPipe`, filtros de domínio e Swagger do backend são os pontos de integração. As migrations TypeORM permanecem versionadas com `synchronize: false`.
- O PostgreSQL 17 e Mailpit permanecem no ambiente Compose. A API e o worker acessam serviços por DNS do Compose.

## Testing Requirements

Unitários para limites multipart e interpretação da mídia. Integração com branch de migration, PostgreSQL, MinIO e fila reais. E2e com Supertest para propriedade, confirmação repetida, processamento no container worker e leitura diretamente do storage. Suites compartilhando banco executam em série.
