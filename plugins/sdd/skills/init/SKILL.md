---
name: init
description: Prepara um projeto para Spec-Driven Development, criando a pasta sdd/ e a constituição. Use quando o usuário pedir para adotar, iniciar ou configurar SDD num projeto, novo ou existente.
argument-hint: "[contexto do projeto]"
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" init *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" init)
---

# Iniciar SDD no projeto

Contexto dado pelo usuário: $ARGUMENTS

1. Confirme que a pasta atual é a raiz do projeto certo. Se já existir `sdd/config.json`, não reinicie: ofereça revisar a constituição.
2. Conheça o projeto antes de perguntar: README, CLAUDE.md, manifestos (`package.json`, `composer.json`, `*.csproj`, `pyproject.toml`...), CI, pastas de teste e alguns arquivos representativos.
3. Rode `node "${CLAUDE_PLUGIN_ROOT}/scripts/sdd.mjs" init --lang <idioma>`, com o idioma em que o usuário escreve.
4. Preencha `sdd/constitution.md`:
   - Comandos e stack: só o que você confirmou nos arquivos. Rode o comando de testes para ver se funciona.
   - Princípios: proponha de 3 a 7, tirados de convenções que o código já segue ou do que o usuário disse. Cada um precisa ser verificável numa revisão. Não invente regras genéricas ("código limpo") nem repita o que o linter garante.
   - Não duplique o CLAUDE.md: referencie-o.
5. Mostre os princípios, diga de onde tirou cada um e pergunte o que mudar. É o documento que afeta todas as mudanças futuras.
6. Explique em uma frase a guarda (`guard` em `sdd/config.json`): `warn` avisa uma vez por sessão ao editar código sem plano aprovado; `ask` pede confirmação; `deny` bloqueia; `off` desliga.

Próximo passo: em projeto novo, `/sdd:specify`. Em projeto existente, também `/sdd:specify`: não é preciso documentar o sistema inteiro antes. Sugira `/sdd:capture` só para a área que vai mudar em seguida.
