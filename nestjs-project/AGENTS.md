# Backend StreamTube

- Aplique as regras de NestJS, TypeScript e TypeORM em [../.claude/rules/](../.claude/rules/).
- Use as camadas controller, service e persistência. Os DTOs validam a entrada, as exceções de domínio passam pelo filtro global e o guard JWT global protege as rotas por padrão.
- Crie migrations versionadas. Use transações para alterações relacionadas e preserve o isolamento dos testes.
- Rodar no Compose. A API se conecta a `db` e `mailpit`. Verifique prontidão antes de executar testes de integração.
- Use `*.spec.ts` para unitários, `*.integration-spec.ts` para integração real e `*.e2e-spec.ts` para Supertest. Consulte a skill de [testes do backend](../.claude/skills/testing-guide-nestjs-project/SKILL.md) e execute as suítes que compartilham banco em série.
