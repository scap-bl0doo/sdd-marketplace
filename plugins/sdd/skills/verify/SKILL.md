---
name: verify
description: Verifica se a implementação de uma mudança SDD cumpre cada cenário da spec, com um agente independente e rastreabilidade de testes. Use quando todas as tarefas estiverem concluídas, antes de arquivar.
argument-hint: "[mudança]"
allowed-tools:
  - Skill(sdd:implement)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" trace *)
---

# Verificar

Mudança: $ARGUMENTS (se vazio, use a que estiver na fase `verify`)

1. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status <mudança>`. Se restarem tarefas, volte a `/sdd:implement`.
2. Rode `prove <mudança>`, com a suíte inteira. Os estados estão em `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc prova`.
3. Chame o agente `sdd:verifier` passando **apenas** o nome da mudança. Não diga que está pronto nem o que já testou.
4. **Convergência.** Confira os achados do agente e da prova e classifique cada um que proceder:

   | Lacuna | O que fazer |
   | --- | --- |
   | `ausente`, `parcial` ou `contradiz` | `converge <mudança> --ref AUTH-001.1 --gap parcial --files "src/a.js" --verify "<comando e resultado>" "<tarefa>"` |
   | Teste falhando sem ID de cenário | Descubra a causa. Se esta mudança quebrou, corrija. Se já falhava antes, mostre ao usuário e combine o que fazer. Não pule nem apague o teste para liberar |
   | Teste fraco | Também `parcial`: a tarefa é reforçar o teste a partir do cenário |
   | Spec errada | Fale com o usuário e atualize o delta, o que exige nova aprovação |
   | Não pedido (código além da spec) | O usuário decide: remover ou especificar |

   Em projeto em inglês, escreva a tarefa em inglês. O script traduz a lacuna no arquivo.

   Se criou tarefas, mostre-as ao usuário em uma linha cada, execute-as com a skill `sdd:implement` e volte ao passo 2. Na segunda volta em diante, passe ao agente de novo só o nome da mudança. **Depois de três voltas com lacunas, pare** e explique o que não está convergindo.
5. Cenários `(manual)`: peça ao usuário para conferir, com o passo a passo. Não os dê como verificados por conta própria.
6. Com tudo cumprido e a prova em dia, rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" mark-verified <mudança>`. Se o usuário aceitar deixar lacunas, use `--accept-gaps "motivo dele"`. Teste falhando não é lacuna: bloqueia sempre, cite ele um cenário ou não.

Relate por cenário o que foi executado e o que ficou sem verificar. "Os testes passam" não basta: diga quais, e o que eles provam. Se o código mudar depois desta etapa, a prova vence e a mudança volta para a verificação.

Próximo: `/sdd:archive`.
