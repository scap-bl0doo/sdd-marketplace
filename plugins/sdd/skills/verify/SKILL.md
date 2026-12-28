---
name: verify
description: Verifica se a implementação de uma mudança SDD cumpre cada cenário da spec, com um agente independente e rastreabilidade de testes. Use quando todas as tarefas estiverem concluídas, antes de arquivar.
argument-hint: "[mudança]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" trace *)
---

# Verificar

Mudança: $ARGUMENTS (se vazio, use a que estiver na fase `verify`)

1. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status <mudança>`. Se restarem tarefas, volte a `/sdd:implement`.
2. Rode `trace <mudança>`. Cenário com `FALTA` não tem teste que o cite.
3. Chame o agente `sdd:verifier` passando **apenas** o nome da mudança. Não diga que está pronto nem o que já testou.
4. Confira os achados. Para cada problema real, decida a origem:
   - **código errado:** corrija e verifique de novo o que foi afetado;
   - **teste fraco ou ausente:** reforce a partir do cenário;
   - **spec errada:** fale com o usuário e atualize o delta, o que exige nova aprovação.
5. Cenários `(manual)`: peça ao usuário para conferir, com o passo a passo. Não os dê como verificados por conta própria.
6. Com tudo cumprido, rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" mark-verified <mudança>`. Se o usuário aceitar deixar cenários sem teste, use `--accept-gaps "motivo dele"`.

Relate por cenário o que foi executado e o que ficou sem verificar. "Os testes passam" não basta: diga quais, e o que eles provam. Se o código mudar depois desta etapa, verifique de novo: a CLI detecta mudança na spec e no plano, não no código.

Próximo: `/sdd:archive`.
