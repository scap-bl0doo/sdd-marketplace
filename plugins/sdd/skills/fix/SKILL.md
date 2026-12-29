---
name: fix
description: Corrige um bug em um projeto com pasta sdd/, com reprodução, causa raiz, teste de regressão e checagem se o erro está no código ou na spec. Use quando o usuário relatar comportamento errado nesses projetos.
argument-hint: "<descrição do bug ou nome de uma mudança existente>"
allowed-tools:
  - Skill(sdd:implement)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" new *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" next-id *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate *)
---

# Corrigir um bug

Relato: $ARGUMENTS

1. Leia a saída de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc fluxo`. Se for trivial e sem efeito no comportamento especificado (um typo, por exemplo), corrija direto.
2. **Reproduza** antes de teorizar, de preferência com um teste que falha: a guarda permite editar testes antes da aprovação. Sem reprodução, diga o que tentou e peça o que falta.
3. **Ache a causa raiz** e confirme com evidência. Uma hipótese plausível não basta.
4. **Classifique**, consultando `sdd/specs/`:
   - A spec já exige o comportamento certo: **o código está errado**. Não há delta; use `--no-delta` e cite o ID existente nas tarefas.
   - A spec exige o comportamento errado: **a spec está errada**. Delta MODIFIED.
   - A spec não diz nada: **havia uma lacuna**. Delta ADDED, só para este comportamento.
5. Crie com `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" new <nome-kebab> --track bugfix [--no-delta]` e preencha `bug.md`. Capriche em "O que não pode mudar" ("What must not change" em inglês): é a proteção contra regressão. Havendo delta, siga `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc specs`.
6. Escreva `tasks.md`, seguindo `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc tasks`. Em geral bastam três: teste que reproduz o bug e falha, correção, e teste do que não pode mudar.
7. Rode `validate <mudança>`, peça uma aprovação única conforme o fluxo e rode `approve <mudança> all`.
8. Com o teste citando o ID do cenário, rode `prove <mudança>` antes de corrigir: sem ver o bug falhar, a verificação não passa.
9. Siga com a skill `sdd:implement`.

Mantenha proporcional: se o `bug.md` ficar mais longo que a correção merece, corte.
