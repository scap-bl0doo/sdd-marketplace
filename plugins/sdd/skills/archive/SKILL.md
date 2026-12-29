---
name: archive
description: Encerra uma mudança SDD verificada, incorporando seus deltas às specs vivas e movendo-a para o arquivo.
argument-hint: "[mudança]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" why)
---

# Arquivar

Mudança: $ARGUMENTS (se vazio, use a que estiver na fase `archive`)

1. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" archive <mudança> --dry-run` e mostre o que entra, muda e sai das specs vivas.
2. Se o usuário já pediu para arquivar e a simulação não traz surpresa, prossiga. Se houver requisito removido ou algo inesperado, confirme antes.
3. Rode `archive <mudança>` e depois `validate`, para conferir as specs resultantes.

**Teste falhando** na última prova impede arquivar: volte a `/sdd:verify`.

**Conflito** significa que outra mudança alterou o mesmo requisito depois da aprovação. Compare as duas versões, atualize o delta com o usuário e peça nova aprovação. `--force` descarta a outra versão: só com pedido explícito.

Se a mudança moveu ou renomeou arquivos, rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" why`: ele aponta os caminhos que não existem mais. Registre o novo em "## Código" ("## Code" em projeto em inglês) da spec viva.

Se o repositório usa Git, sugira incluir `sdd/` no mesmo commit ou PR do código, para que spec e implementação andem juntas.
