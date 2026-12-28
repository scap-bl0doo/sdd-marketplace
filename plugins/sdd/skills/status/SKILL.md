---
name: status
description: Mostra as mudanças SDD ativas, a fase e as aprovações de cada uma e o próximo passo.
argument-hint: "[mudança]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" why *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" why)
---

# Situação

Mudança: $ARGUMENTS

Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status [mudança]` e `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate`. Resuma em poucas linhas: onde cada mudança está, o que a bloqueia e o próximo comando. Se a pergunta for sobre um arquivo ("o que depende disto?"), rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" why <arquivo>`. Prova vencida quer dizer que o código mudou depois dela. Aprovação vencida quer dizer que o artefato, ou um anterior, mudou depois do "sim" do usuário. Não altere nada.
