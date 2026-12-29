# sdd: Spec-Driven Development para o Claude Code

Aplica SDD aos seus projetos: a especificação é escrita e aprovada antes do código, o código é verificado contra ela, e ela continua viva depois da entrega.

**Requisitos:** Claude Code e Node.js 18 ou mais novo no PATH. Funciona com qualquer linguagem de projeto.

## Instalar

```text
/plugin install sdd --marketplace scap-bl0doo/sdd-marketplace
```

## Começo rápido

```text
/sdd:init                                  uma vez por projeto
/sdd:specify exportar pedidos em CSV       uma vez por mudança
```

O plugin escolhe o tamanho do processo, pede sua aprovação onde ela importa e sempre indica o próximo comando. Para se localizar, use `/sdd:status`.

## As trilhas

| Trilha | Quando | Fluxo |
| --- | --- | --- |
| Nenhuma | Typo, bump, protótipo descartável | Faça direto |
| `quick` | Mudança pequena e clara | spec + tarefas → **uma aprovação** → implementar → verificar → arquivar |
| `full` | Dados, contratos, segurança, dinheiro, várias capacidades | spec → **aprovação** → design → **aprovação** → tarefas → **aprovação** → implementar → verificar → arquivar |
| `bugfix` | Comportamento errado | reproduzir → causa raiz → **uma aprovação** → corrigir → verificar → arquivar |

## Comandos

| Comando | Função |
| --- | --- |
| `/sdd:guide` | Tira dúvidas sobre o método e indica por onde ir |
| `/sdd:init` | Cria `sdd/` e a constituição do projeto |
| `/sdd:capture <capacidade>` | Gera a spec do comportamento de código existente |
| `/sdd:specify <mudança>` | Triagem, proposta e delta de spec |
| `/sdd:clarify` | Resolve ambiguidades com até 5 perguntas |
| `/sdd:design` | Decisões técnicas (só na trilha `full`) |
| `/sdd:tasks` | Tarefas ligadas a requisitos, cada uma com sua verificação |
| `/sdd:implement` | Executa as tarefas aprovadas |
| `/sdd:fix <bug>` | Trilha de correção |
| `/sdd:review` | Revisão independente dos artefatos |
| `/sdd:verify` | Prova cada cenário e transforma lacunas em tarefas, até fechar |
| `/sdd:archive` | Incorpora os deltas às specs vivas |
| `/sdd:status` | Situação e próximo passo |

## O que fica no seu projeto

```text
sdd/
├── config.json            idioma, guarda e padrões de teste
├── constitution.md        princípios que valem para toda mudança
├── specs/<capacidade>/    o que o sistema faz hoje (specs vivas)
├── changes/<mudança>/     trabalho em andamento
└── archive/               histórico
```

Versione tudo junto com o código.

## O que é garantido por script

Estas regras ficam em `scripts/`, sem depender do julgamento do modelo:

- **Gates:** nada é aprovado com dúvida em aberto, requisito sem cenário, tarefa sem verificação ou requisito sem tarefa.
- **Aprovações com hash:** editar um artefato aprovado vence a aprovação dele e das fases seguintes.
- **Prova por cenário:** cada cenário novo é visto falhando e depois passando. Teste pulado, ausente ou que nunca falhou não conta. Se o código mudar, a prova vence.
- **Suíte verde:** qualquer teste falhando na última prova impede verificar e arquivar, mesmo que o nome dele não cite um cenário.
- **Memória do código:** ao ler ou editar um arquivo, o Claude recebe os requisitos vivos que ele sustenta.
- **Rastreabilidade:** requisito → tarefa → teste, pelo ID do cenário (`AUTH-001.1`, ou `AUTH_001_1` em nomes de função).
- **Conflitos:** duas mudanças no mesmo requisito não se sobrescrevem em silêncio.

**O que não é garantido:**

- A prova mostra que o teste falhou e depois passou, não que ele afirma a coisa certa. Isso cabe ao agente `verifier` e a você.
- A memória conhece os arquivos listados nas tarefas, na seção "Código" das specs e os que citam IDs. Arquivo renomeado perde a ligação até ser registrado de novo; `why` mostra quais.
- A memória é um aviso, não um bloqueio. Quem impede a quebra de seguir adiante é a prova.
- Lacunas podem ser aceitas com um motivo, que fica registrado. Teste falhando, não.
- `approve` é executado pelo Claude depois do seu "sim". O script não tem como provar que você respondeu.
- A guarda e a memória só veem as ferramentas de leitura e edição. Arquivo lido ou alterado por comando de shell passa sem aviso.

## Configuração (`sdd/config.json`)

| Campo | Valores |
| --- | --- |
| `language` | Idioma dos artefatos: `pt-BR` (padrão) ou `en`. Define os modelos e os títulos gravados pelo script. Em outro idioma, eles saem em português. As mensagens da CLI são sempre em português |
| `guard` | Ao editar código sem tarefas aprovadas: `warn` avisa uma vez por sessão (padrão), `ask` pede confirmação, `deny` bloqueia, `off` desliga |
| `guardIgnore` | Globs que a guarda ignora. Testes são sempre livres |
| `testCommand` | Comando que roda a suíte e gera um relatório JUnit XML. Necessário para a prova ([exemplos](reference/prova.md)) |
| `testReport` | Onde o relatório é gravado (padrão `sdd/.cache/junit.xml`) |
| `memory` | `true` (padrão) mostra os requisitos ao ler ou editar um arquivo; `false` desliga |
| `testPathRegex` | Como reconhecer arquivos de teste no seu projeto |

Para usar modelos próprios, copie um arquivo de `templates/` (ou `templates/en/`) para `sdd/templates/` e edite.

Para reduzir pedidos de permissão, adicione ao `settings.json`:

```json
{ "permissions": { "allow": ["Skill(sdd *)"] } }
```

O `prove` executa o `testCommand` do projeto. Por isso ele não vem pré-aprovado: em repositório de terceiros, confira o comando antes de permitir.

Fora de projetos com `sdd/config.json`, os hooks não fazem nada.

## Desenvolvimento

```text
node --test                                testes, na pasta do plugin
claude plugin validate --strict .          validação do formato
claude --plugin-dir <pasta do plugin>      testar sem instalar
```

O que mudou em cada versão está no [CHANGELOG](CHANGELOG.md). A pesquisa por trás das decisões está em [docs/METODOLOGIA.md](docs/METODOLOGIA.md).
