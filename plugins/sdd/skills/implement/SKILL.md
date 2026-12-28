---
name: implement
description: Implementa as tarefas aprovadas de uma mudança SDD, uma a uma, com teste e verificação em cada passo. Use para começar ou retomar a implementação.
argument-hint: "[mudança] [tarefa ou intervalo]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" trace *)
---

# Implementar

Alvo: $ARGUMENTS (se vazio, use a mudança na fase `implement`)

1. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status <mudança>`. Se a fase não for `implement`, siga o próximo passo indicado. Não implemente com aprovação pendente ou vencida.
2. Leia a constituição, os deltas, `design.md` (se houver) e `tasks.md`. Releia-os ao retomar depois de uma pausa.
3. Rode a suíte antes de começar, para saber o que já falhava.

Para cada tarefa, na ordem e respeitando dependências:

1. Releia os cenários dos requisitos citados.
2. Em tarefa de teste, escreva a asserção a partir do **cenário**, não do código, e cite o ID no nome do teste ou num comentário: `AUTH-001.1`, ou `AUTH_001_1` onde ponto e hífen não são permitidos. Rode e veja falhar pelo motivo certo.
3. Implemente o necessário para a tarefa, seguindo os padrões do projeto. Nada além dela: melhorias vizinhas viram sugestão ao final.
4. Execute o `Verificar:` da tarefa e leia a saída.
5. Só com a verificação passando, troque `- [ ]` por `- [x]`. Marcar não invalida a aprovação.

Pare e fale com o usuário quando:
- a spec estiver errada, contraditória ou omissa em algo que muda o comportamento (veja "Quando a realidade discorda do plano" em `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc fluxo`);
- a mesma verificação falhar três vezes: explique o que tentou e sua hipótese;
- a tarefa exigir algo destrutivo ou fora do plano aprovado.

Nunca enfraqueça um teste, pule uma verificação ou mude a spec só para avançar.

Ao concluir, rode a suíte completa e `trace <mudança>`, relate tarefas feitas, resultado real dos testes e desvios. Próximo: `/sdd:verify`.
