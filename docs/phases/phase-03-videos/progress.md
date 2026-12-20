# phase-03-videos — Progress

**Status:** in_progress
**SIs:** 2/4 completed

### SI-03.1 — Infraestrutura e configuração
- **Status:** completed
- **Tests:** `docker compose config --quiet`, PostgreSQL pronto, Redis `PONG` com AOF e `noeviction`, MinIO com bucket privado. O Compose completo subiu e exportou OpenAPI no [GitHub Actions](https://github.com/evandrolima7/mba-ia-greenfield-project/actions/runs/50661468944).
- **Observations:**
  - A branch `dev` do fork foi avançada para a base da Fase 02 disponível em `upstream/main` antes de iniciar a Fase 03.
  - A instalação inicial do baseline no Docker foi interrompida por falta de espaço físico no volume do Windows.

### SI-03.2 — Modelo e upload multipart
- **Status:** completed
- **Tests:** 151 testes unitários e de integração aprovados no [GitHub Actions](https://github.com/evandrolima7/mba-ia-greenfield-project/actions/runs/50661468944). A migration de vídeos aplica e reverte em um banco de testes descartável.
- **Observations:**
  - O teste de integração cobre duas partes reais no MinIO e a confirmação concorrente. O limite de 10 GiB é exercitado no cadastro e na assinatura das 160 partes.
  - A primeira execução deixou exposto um problema do teste antigo de migrations com o enum de autenticação em um banco já migrado. A execução em banco descartável removeu essa dependência.

### SI-03.3 — Fila e processamento
- **Status:** pending
- **Tests:** unitários de metadados aprovados. E2E do consumo e processamento em nova execução.
- **Observations:**
  - O primeiro E2E do worker confirmou que o BullMQ 6 precisa do cliente ioredis instalado separadamente ao receber opções de conexão. A implementação fixa ioredis 5.11.1, compatível com TypeORM, e aguarda a conexão antes de iniciar o processamento.

### SI-03.4 — Entrega do vídeo e fechamento
- **Status:** pending
- **Tests:** e2e de Range, download, thumbnail e autorização adicionados; Definition of Done pendente.
- **Observations:** none
