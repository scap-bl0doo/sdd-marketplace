---
name: specify
description: Começa ou continua a especificação de uma mudança de comportamento em um projeto com pasta sdd/, com triagem de tamanho, proposta e delta de spec. Use quando o usuário pedir uma funcionalidade nova ou alteração de comportamento nesses projetos. Para bugs, use fix.
argument-hint: "<descrição da mudança ou nome de uma existente>"
allowed-tools:
  - Skill(sdd:tasks)
  - Skill(sdd:capture)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" new *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" next-id *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate *)
---

# Especificar

Pedido: $ARGUMENTS

Nesta fase não se escreve código de produção.

1. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status`. Se o pedido for uma mudança existente, continue dela.
2. Leia a saída de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc fluxo` e `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc specs`.
3. **Triagem.** Escolha a trilha e diga qual e por quê, em uma frase. Se não precisa de SDD, diga e ofereça fazer direto. Se o pedido junta mudanças independentes, proponha separá-las.
4. **Contexto.** Leia a constituição, as specs vivas relacionadas e o código que hoje faz algo parecido. Se a área existe no código mas não tem spec, sugira `/sdd:capture`; se o usuário preferir seguir, especifique só o que muda, como ADDED. Em refatoração nada muda, então a captura vem antes (veja o passo 6).
5. **Dúvidas.** Pergunte apenas o que muda o que será construído e que você não consegue descobrir sozinho: no máximo 5 perguntas, com uma recomendação em cada. O resto vira premissa explícita. Registre as respostas em "Esclarecimentos" ("Clarifications" em projeto em inglês).
6. **Escreva** no idioma de `language` em `sdd/config.json`, mantendo os títulos do modelo. Crie com `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" new <nome-kebab> --track quick|full`. Depois:
   - `proposal.md`: o quê e o porquê.
   - `specs/<capacidade>/spec.md`: o delta, seguindo `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc delta-spec`. IDs vêm de `next-id`.

   Refatoração sem mudança de comportamento: crie com `--no-delta`. As tarefas citam os requisitos vivos que o código sustenta, porque são eles que provam que nada mudou. Se a área não tem spec, use antes a skill `sdd:capture`, só na capacidade afetada, e cite os IDs capturados.
7. Rode `validate <mudança> --until spec` e corrija os erros.

**Trilha `full`:** passe só o nome da mudança e a fase `spec` ao agente `sdd:spec-reviewer`. Corrija o que proceder, sem repetir a revisão a menos que havia bloqueantes. Então peça a aprovação conforme a seção "Aprovação" do fluxo e rode `approve <mudança> spec`. Próximo: `/sdd:design`.

**Trilha `quick`:** não peça aprovação ainda. Siga direto com a skill `sdd:tasks`, que pede uma aprovação única para spec e tarefas.
