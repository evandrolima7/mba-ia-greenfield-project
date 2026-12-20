# StreamTube

Este monorepo reúne a API NestJS em `nestjs-project/`, o frontend Next.js em `next-frontend/` e a documentação em `docs/`. O escopo de cada fase está em [docs/project-plan.md](docs/project-plan.md).

## Fluxo de trabalho

- Para pesquisas, planejamento e implementação de fases, use a skill [streamtube-phase-workflow](.agents/skills/streamtube-phase-workflow/SKILL.md). Consulte os estágios originais e suas referências conforme indicado pela skill.
- No backend, aplique as [rules do projeto](.claude/rules/) cujos caminhos correspondam aos arquivos editados. No frontend, consulte também [next-frontend/CLAUDE.md](next-frontend/CLAUDE.md).
- Consulte as APIs oficiais pelo Context7 antes de adotar bibliotecas. Confira a versão com o manifesto e o lockfile. A configuração MCP de projeto está em [.codex/config.toml](.codex/config.toml).
- Use Git Flow. Crie branches `feature/*` a partir de `dev` e integre de volta em `dev`. Reserve `main` para releases.
- Execute serviços e testes em containers. Use nomes do Compose para conexões entre serviços. Mantenha mudanças no escopo da fase.
- A Definition of Done exige testes relevantes (unitários, integração e e2e), suíte completa, TypeScript com `npx tsc --noEmit` e `npm run lint`.

## Vídeos

A Fase 03 está em [docs/phases/phase-03-videos/](docs/phases/phase-03-videos/). A API autoriza o upload multipart direto no MinIO. O PostgreSQL guarda o vídeo e a intenção de processamento. O worker usa BullMQ/Redis e FFmpeg e gera a thumbnail. A reprodução e o download saem do storage por URL temporária, sob autorização do dono.
