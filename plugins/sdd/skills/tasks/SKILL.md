---
name: tasks
description: Quebra uma mudança SDD especificada em tarefas pequenas, ordenadas, ligadas a requisitos e com verificação executável.
argument-hint: "[mudança]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" trace *)
---

# Planejar tarefas

Mudança: $ARGUMENTS (se vazio, use a que estiver nesta fase)

1. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status <mudança>`. Na trilha `full`, spec e design precisam estar aprovados.
2. Leia a saída de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc fluxo`, a constituição e os artefatos da mudança. Na trilha `quick`, olhe também o código a ser tocado, já que não há design.
3. Escreva `tasks.md` a partir de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc tasks`:
   - Organize por fatias que funcionam de ponta a ponta, não por camada. A primeira fatia entrega o cenário mais importante.
   - Em cada fatia, o teste que falha vem antes da implementação, salvo se a constituição disser outra coisa.
   - Em refatoração (`--no-delta`, fora da trilha `bugfix`), as tarefas citam os requisitos vivos a preservar. Cenário sem teste (`trace`) ganha um **antes** da refatoração, que já passa com o código atual. Se a área não tem spec, volte a `/sdd:capture`.
   - Toda tarefa cita requisitos (`[AUTH-001]`) ou é `[INFRA]`.
   - `Arquivos:` (`Files:` em inglês) traz caminhos reais. `Verificar:` (`Verify:`) traz um comando com o resultado esperado, que falharia se a tarefa estivesse errada.
   - Inclua uma tarefa que exercite os componentes **juntos** sempre que houver integração.
   - Não crie tarefas para atualizar as specs vivas: o arquivamento faz isso.
4. Rode `validate <mudança>` e corrija os erros.
5. Na trilha `full`, passe só o nome da mudança e a fase `tasks` ao agente `sdd:spec-reviewer` e corrija o que proceder.
6. Peça a aprovação conforme o fluxo. Depois, `approve <mudança> tasks` na trilha `full`, ou `approve <mudança> all` na `quick`, em que o usuário aprova spec e tarefas juntas.

Próximo: `/sdd:implement`.
