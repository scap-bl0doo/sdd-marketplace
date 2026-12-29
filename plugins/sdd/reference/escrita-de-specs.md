# Como escrever specs

## Onde cada coisa mora

| Pergunta | Lugar |
| --- | --- |
| O que o sistema faz hoje? | `sdd/specs/<capacidade>/spec.md` (spec viva) |
| O que vai mudar no comportamento? | `sdd/changes/<mudança>/specs/<capacidade>/spec.md` (delta) |
| Por que mudar, e até onde? | `proposal.md` ou `bug.md` |
| Como construir? | `design.md` |
| Em que passos? | `tasks.md` |
| O que vale para qualquer mudança? | `sdd/constitution.md` |

Uma capacidade é algo que o sistema oferece (`autenticacao`, `faturamento`), não uma camada técnica (`controllers`). Nomes de pasta em kebab-case, sem acento.

**Teste do quê/como:** se a frase continuaria verdadeira após reescrever o sistema em outra stack, ela é spec. Caso contrário, é design. Exceção: contratos externos (API pública, formato de arquivo) são comportamento, porque outros dependem deles.

## Requisitos (EARS)

| Tipo | Português | Inglês |
| --- | --- | --- |
| Sempre vale | O sistema DEVE ... | The system SHALL ... |
| Evento | QUANDO <gatilho>, o sistema DEVE ... | WHEN <trigger>, the system SHALL ... |
| Estado | ENQUANTO <estado>, o sistema DEVE ... | WHILE <state>, the system SHALL ... |
| Indesejado | SE <condição>, ENTÃO o sistema DEVE ... | IF <condition>, THEN the system SHALL ... |
| Opcional | ONDE <recurso existe>, o sistema DEVE ... | WHERE <feature>, the system SHALL ... |

Escreva no idioma de `language` em `sdd/config.json`. O validador aceita os dois.

Combine quando preciso: `ENQUANTO <estado>, QUANDO <gatilho>, o sistema DEVE ...`

Um requisito = um comportamento. Dois verbos independentes ligados por "e" costumam ser dois requisitos.

## Formato

```markdown
### AUTH-001: Bloqueio após falhas

SE houver 5 falhas de login em 15 minutos para a mesma conta, ENTÃO o sistema DEVE recusar novos logins por 15 minutos.

#### AUTH-001.1: Quinta falha bloqueia

- DADO uma conta com 4 falhas nos últimos 15 minutos
- QUANDO ocorre mais uma falha
- ENTÃO o login seguinte é recusado, mesmo com a senha correta
```

- IDs vêm de `next-id <PREFIXO>`, nunca de cabeça. Não são reutilizados nem renumerados.
- Para um segundo ID novo com o mesmo prefixo, some 1 ou rode o comando de novo depois de salvar o arquivo.
- Cenário que só uma pessoa consegue checar termina com `(manual)` no título.
- Cubra o caminho feliz, o limite e a falha que importam. Não invente cenários para encher.

## Palavras fixas

`ADDED`, `MODIFIED`, `REMOVED`, `(manual)`, `[P]` e `[INFRA]` são iguais nos dois idiomas. As demais:

| Português | Inglês |
| --- | --- |
| `DADO`, `QUANDO`, `ENTÃO` | `GIVEN`, `WHEN`, `THEN` |
| `## Propósito`, `## Requisitos`, `## Código` | `## Purpose`, `## Requirements`, `## Code` |
| `Motivo:` | `Reason:` |
| `Arquivos:`, `Verificar:`, `(depende: T001)` | `Files:`, `Verify:`, `(depends: T001)` |
| `[ESCLARECER: pergunta]` | `[NEEDS CLARIFICATION: question]` |

## Deltas

- `## ADDED`: requisito novo.
- `## MODIFIED`: o bloco **inteiro** com o novo texto. Ele substitui o anterior; cenário omitido é cenário apagado.
- `## REMOVED`: `### ID: título` e uma linha `Motivo:`.
- Mudar só o título também é MODIFIED: o ID é a identidade.

## Armadilhas

- **Termos vagos** (rápido, robusto, amigável, "adequadamente"): troque por número, exemplo ou comportamento observável.
- **Pseudocódigo disfarçado de spec:** detalha o como e perde o quê.
- **Excesso:** um bug pequeno não precisa de 4 histórias e 16 critérios. Se há uma só leitura razoável, não detalhe mais.
- **Suposição silenciosa:** registre em Premissas, ou marque `[ESCLARECER: pergunta]`. A marca impede a aprovação até ser resolvida.
