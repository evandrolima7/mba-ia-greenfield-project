---
name: streamtube-phase-workflow
description: Conduza pesquisas, planejamento e implementação de fases do StreamTube com os artefatos, revisões e testes do pipeline do repositório.
---

# Pipeline de fase do StreamTube

Use `docs/project-plan.md`, o diagrama de arquitetura, as decisões anteriores e o código para delimitar a fase. Consulte `docs/phases/phase-02-auth/` para o formato.

1. **Research** — leia [research](../../../.claude/skills/research/SKILL.md). Compare opções com fontes primárias e registre recomendações e decisões em `docs/decisions/technical-decisions-<slug>.md`.
2. **Context** — [plan-context](../../../.claude/skills/plan-context/SKILL.md). Extraia capacidades, decisões, dependências, convenções, testes e trabalho diferido em `docs/phases/<slug>/context.md`.
3. **Validate** — [plan-validate](../../../.claude/skills/plan-validate/SKILL.md). Procure inconsistências, ambiguidades, decisões faltantes, dependências sem produtor e conflitos com fases anteriores. Registre o veredito e os achados em `validation.md`.
4. **Resolve** — [plan-resolve](../../../.claude/skills/plan-resolve/SKILL.md). Resolva os achados nas fontes e fixe bibliotecas e APIs em `library-refs.md`, consultando Context7. Repita a validação até `clean`.
5. **Build** — [plan-build](../../../.claude/skills/plan-build/SKILL.md). Gere `<slug>.md` com SIs, Technical Specifications, Dependency Map e Deliverables. Use [plan-test-specs](../../../.claude/skills/plan-test-specs/SKILL.md) se houver pedido de specs separadas.
6. **Implement** — [implement](../../../.claude/skills/implement/SKILL.md). Implemente em ordem de dependências. Execute a suíte relevante de cada SI antes de avançar. Registre o resultado em `progress.md` e finalize com a Definition of Done.

Em Codex, aplique as referências dos estágios manualmente quando comandos ou chamadas de agentes do Claude estiverem indisponíveis. Dentro do estágio que pede uma leitura especializada, use o perfil [streamtube_reader](../../../.codex/agents/streamtube-reader.toml) ou reproduza seu checklist, conforme o ambiente. A etapa conduz a leitura e consolida suas evidências no artefato.

Referências oficiais do port: [AGENTS.md](https://developers.openai.com/codex/guides/agents-md), [skills](https://developers.openai.com/codex/skills), [MCP](https://developers.openai.com/codex/mcp) e [subagentes](https://developers.openai.com/codex/subagents).
