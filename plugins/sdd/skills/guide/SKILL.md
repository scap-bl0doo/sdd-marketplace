---
name: guide
description: Explica Spec-Driven Development e indica por onde começar ou qual o próximo passo. Use quando o usuário perguntar sobre SDD, como usar este plugin, ou qual trilha escolher para uma mudança num projeto com pasta sdd/.
argument-hint: "[dúvida ou mudança em mente]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
---

# Guia de SDD

Pedido: $ARGUMENTS

1. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status`. Se não houver projeto SDD, o ponto de partida é `/sdd:init`.
2. Leia a saída de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc fluxo`. Para dúvidas sobre redação de requisitos, leia também a de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc specs`.
3. Responda à dúvida e recomende **um** próximo comando, com o motivo.

Se a mudança em mente não justifica SDD, diga isso. Usar a menor quantidade de especificação que remove a ambiguidade é parte da metodologia.

| Comando | Para quê |
| --- | --- |
| `/sdd:init` | Preparar o projeto e a constituição |
| `/sdd:capture` | Documentar o comportamento de código que já existe |
| `/sdd:specify` | Começar uma mudança: triagem, proposta e delta de spec |
| `/sdd:clarify` | Resolver ambiguidades de uma spec |
| `/sdd:design` | Decisões técnicas (trilha completa) |
| `/sdd:tasks` | Quebrar em tarefas verificáveis |
| `/sdd:implement` | Executar as tarefas aprovadas |
| `/sdd:fix` | Corrigir um bug com causa raiz e proteção contra regressão |
| `/sdd:review` | Revisão independente dos artefatos |
| `/sdd:verify` | Conferir a implementação contra cada cenário |
| `/sdd:archive` | Incorporar os deltas às specs vivas |
| `/sdd:status` | Onde cada mudança está |
