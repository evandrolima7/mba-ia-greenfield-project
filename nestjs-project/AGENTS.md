# Backend StreamTube

- Aplique as regras de NestJS, TypeScript e TypeORM em [../.claude/rules/](../.claude/rules/).
- Use as camadas controller, service e persistência. Os DTOs validam a entrada, as exceções de domínio passam pelo filtro global e o guard JWT global protege as rotas por padrão.
- Crie migrations versionadas. Use transações para alterações relacionadas e preserve o isolamento dos testes.
- Rodar no Compose. A API se conecta a `db` e `mailpit`. Verifique prontidão antes de executar testes de integração.
- Use `*.spec.ts` para unitários, `*.integration-spec.ts` para integração real e `*.e2e-spec.ts` para Supertest. Consulte a skill de [testes do backend](../.claude/skills/testing-guide-nestjs-project/SKILL.md) e execute as suítes que compartilham banco em série.

## Vídeos

- [src/videos/](src/videos/) contém controller, serviço, repositório, DTOs, storage e processamento. A migration `1797768000000-CreateVideos.ts` cria os vídeos associados ao canal.
- O Compose prepara o schema e o bucket no serviço `setup`. O processo separado `video-worker` reconcilia os vídeos pendentes, consome a fila `video-processing` em Redis e usa FFmpeg e ffprobe.
- As rotas sob `/videos` criam e consultam rascunhos, assinam partes, confirmam o upload e redirecionam a mídia pronta. Consulte [o contrato](../docs/phases/phase-03-videos/phase-03-videos.md#api-contracts).
- Execute `npm test -- --runInBand`, `npx tsc --noEmit` e `npm run lint` em `nestjs-api`. Execute `npm run test:e2e -- --runInBand` em `video-worker` para gerar o vídeo de teste com FFmpeg e validar o pipeline real.
