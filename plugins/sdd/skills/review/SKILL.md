---
name: review
description: Pede uma revisão independente, em contexto limpo, dos artefatos de uma mudança SDD (spec, design ou tarefas). Não revisa código.
argument-hint: "[mudança] [spec|design|tasks]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate *)
---

# Revisar artefatos

Alvo: $ARGUMENTS (se vazio, use a mudança ativa e sua fase atual; depois de `tasks`, revise `tasks`)

1. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate <mudança> --until <fase>`. Erros de formato vêm primeiro.
2. Chame o agente `sdd:spec-reviewer` passando **apenas** o nome da mudança e a fase. Não inclua sua opinião, justificativas nem o que ele deve ignorar: isso contamina a revisão.
3. Avalie cada achado abrindo o trecho citado. O revisor também erra.
4. Apresente os achados que procedem, por gravidade, e os que você descartou, com o motivo. Pergunte quais corrigir.

Revise de novo só se havia bloqueantes, e uma vez apenas.
