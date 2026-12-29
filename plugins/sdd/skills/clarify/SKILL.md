---
name: clarify
description: Encontra e resolve ambiguidades na spec de uma mudança SDD ativa, com poucas perguntas objetivas ao usuário. Use quando houver marcas [ESCLARECER], ou quando o usuário quiser refinar uma spec antes do design.
argument-hint: "[mudança]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate *)
---

# Esclarecer

Mudança: $ARGUMENTS (se vazio, use a única ativa segundo `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status`; havendo várias, pergunte)

1. Leia a intenção (`proposal.md` ou `bug.md`), os deltas e as specs vivas relacionadas.
2. Procure lacunas em: escopo e papéis, dados e ciclo de vida, limites e volumes, falhas e concorrência, permissões e privacidade, integrações, compatibilidade com o que já existe, vocabulário e critério de pronto. Inclua as marcas `[ESCLARECER]` ou `[NEEDS CLARIFICATION]` e as premissas mais arriscadas.
3. Elimine o que o código, a constituição ou o bom senso já respondem. Ordene o resto por impacto: quanto retrabalho causaria um palpite errado?
4. Faça **no máximo 5** perguntas, com opções concretas e uma recomendação justificada. Se nenhuma dúvida relevante sobrou, diga isso e não pergunte nada.
5. Para cada resposta, atualize o requisito ou cenário afetado, substituindo o texto antigo em vez de somar outro, e registre uma linha em "Esclarecimentos" ("Clarifications" em projeto em inglês): `- AAAA-MM-DD: pergunta → resposta`. No `bug.md`, crie essa seção se precisar.
6. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate <mudança> --until spec`.

Resuma o que mudou. Se a spec já estava aprovada, avise que a aprovação venceu e retome pelo próximo passo indicado em `status`.
