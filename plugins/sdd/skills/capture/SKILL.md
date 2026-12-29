---
name: capture
description: Cria specs vivas a partir de código existente, documentando o comportamento atual de uma capacidade. Use em projetos SDD já em andamento quando a área a ser alterada ainda não tem spec.
argument-hint: "<capacidade> [caminhos]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" trace *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" trace)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" status)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" next-id *)
---

# Capturar o comportamento existente

Alvo: $ARGUMENTS

Uma capacidade por vez, de preferência a que vai mudar em breve. Se o alvo for "o sistema todo", liste as capacidades que encontrou e peça para escolher uma.

1. Leia a saída de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" doc specs`.
2. Passe a capacidade, os caminhos e o idioma ao agente `sdd:code-archaeologist`.
3. Confira por amostragem as evidências, começando pelas de confiança média e baixa. Descarte o que não se sustentar.
4. Leve ao usuário só o que precisa de decisão: suspeitas de bug (é intencional?) e perguntas sem resposta no código. **Bug confirmado não vira requisito.** Deixe-o fora da spec e sugira `/sdd:fix`.
5. Escreva `sdd/specs/<capacidade>/spec.md`. Se `language` em `sdd/config.json` for inglês, os títulos são `## Purpose`, `## Requirements` e `## Code`:

   ```markdown
   # <Nome da capacidade>

   ## Propósito

   ...

   ## Requisitos

   ### ABC-001: ...

   ## Código

   - `src/caminho/arquivo.js`: ABC-001, ABC-002
   ```

   A seção "Código" (ou "Code") liga arquivos a requisitos. É ela que faz o plugin avisar quem editar esses arquivos depois. Para arquivos entregues por mudanças SDD, a ligação vem das tarefas e não precisa ser escrita.

   O primeiro ID vem de `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" next-id <PREFIXO>`.
6. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" validate` e corrija os erros.
7. Resuma: requisitos capturados, o que ficou de fora e os cenários sem teste (`trace`), que são os pontos mais arriscados de mexer.

Esta é a única skill que escreve direto em `sdd/specs/`, porque registra o que já existe. Mudança de comportamento passa sempre por um delta.
