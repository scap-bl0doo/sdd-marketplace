---
name: design
description: Produz o design técnico de uma mudança SDD da trilha completa cuja spec já foi aprovada, com decisões, contratos, integrações e riscos.
argument-hint: "[mudança]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate *)
---

# Projetar

Mudança: $ARGUMENTS (se vazio, use a que estiver na fase `design`)

1. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status <mudança>`. A spec precisa estar aprovada; se não estiver, volte a `/sdd:specify`. A trilha `quick` não tem design.
2. Leia a saída de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc fluxo`, a constituição, a proposta e os deltas.
3. **Investigue o código antes de decidir.** Localize o que já resolve parte do problema, os padrões em uso e os pontos que serão tocados. Abra cada arquivo que for citar: afirmação errada sobre o código é a falha mais comum desta fase. Para bibliotecas externas, confirme versão e API na documentação.
4. Escreva `design.md` a partir de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc design`. Registre decisões e motivos, sem pseudocódigo. Apague seções que não se aplicam.
5. Se houver uma decisão com consequências reais e sem vencedor claro, apresente as opções com sua recomendação e deixe o usuário escolher.
6. Se o design revelar que a spec está errada ou incompleta, pare e trate disso primeiro.
7. Rode `validate <mudança> --until design`. Passe só o nome da mudança e a fase `design` ao agente `sdd:spec-reviewer` e corrija o que proceder.
8. Peça a aprovação conforme o fluxo e rode `approve <mudança> design`.

Próximo: `/sdd:tasks`.
