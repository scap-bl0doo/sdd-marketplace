# SDD: o que a pesquisa mostrou e como o plugin responde

Pesquisa feita em 28/12/2026 e conferida contra as fontes em 29/12/2026. O sinal ◐ marca afirmações que dependem de um trecho que não pôde ser lido no original, só num resumo automático da página. O que foi lido de cada fonte está em [Como cada fonte foi lida](#como-cada-fonte-foi-lida).

## O que é

Em SDD, a especificação é o artefato que orienta o trabalho, e o código é verificado contra ela. O ciclo comum às ferramentas é **especificar → planejar → dividir em tarefas → implementar → validar**, com revisão humana entre as etapas.

Há três níveis de rigor, segundo [Böckeler](https://www.martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) e [Piskala](https://arxiv.org/html/2602.00180):

| Nível | A spec... | Indicado para |
| --- | --- | --- |
| Spec-first | orienta a construção e depois pode ser descartada | Entregas pontuais |
| **Spec-anchored** | é mantida e evolui com o código | A maioria dos sistemas em produção, segundo Piskala |
| Spec-as-source | é a única coisa que pessoas editam | Domínios com geração de código confiável |

Este plugin é **spec-anchored**.

## O que veio de cada ferramenta

| Fonte | Aproveitado | Deixado de fora |
| --- | --- | --- |
| [Spec Kit](https://github.com/github/spec-kit) (GitHub) | Constituição, no máximo 5 perguntas de esclarecimento, tarefas `[P]` com ID | Muitos arquivos por feature |
| [Kiro](https://kiro.dev/docs/specs/) (AWS) | Três documentos, fluxo próprio para bugs com seção do que não pode mudar | Variante que começa pelo design |
| [OpenSpec](https://github.com/Fission-AI/OpenSpec) | Specs vivas, deltas ADDED/MODIFIED/REMOVED, arquivamento com mesclagem | Requisito identificado pelo nome: aqui o ID é estável |
| [EARS](https://alistairmavin.com/ears/) | Padrões de frase para requisitos | |

O [Technology Radar da Thoughtworks](https://www.thoughtworks.com/radar/tools/openspec) passou o OpenSpec de *Assess* (abril de 2026) para *Trial* (novembro de 2026), elogiando o uso em código existente, e lembra que manter a spec exige disciplina.

## Críticas e respostas

| Problema relatado | Resposta no plugin |
| --- | --- |
| Um fluxo só para tudo: no Kiro, um bug pequeno virou 4 histórias e 16 critérios (Böckeler) | Triagem com trilhas, incluindo "não use SDD" |
| Excesso de markdown repetitivo para revisar (Böckeler) | No máximo 4 tipos de documento por mudança; o Claude resume em vez de colar |
| O agente ignora ou duplica o que já existe (Böckeler) | O design exige abrir cada arquivo citado, e o revisor confere |
| Vira [cascata](https://www.scrum.org/resources/blog/spec-driven-development-isnt-waterfall-unless-youre-using-it-way) quando se tenta responder tudo de antemão | Mudar a spec é normal: só pede nova aprovação |
| A spec se afasta do código (Piskala e outros) | Specs vivas, IDs nos testes e mesclagem no arquivamento |
| Spec errada gera código fielmente errado (Piskala) | Revisão independente antes da aprovação e premissas explícitas |

## O que a evidência diz

A evidência é promissora, mas ainda pequena. Não há base para prometer ganho de produtividade.

- [Estudo de fluxo com gates](https://arxiv.org/html/2611.05094v1): nos quatro projetos com relatórios do revisor, 15 de 20 artefatos tiveram ao menos um achado bloqueante na primeira revisão. O estudo cobre 9 features em 7 projetos, sem grupo de controle, todas conduzidas pelos próprios autores. O revisor é um modelo, e os achados foram contados, não confirmados como defeitos ◐. **Aqui:** revisor em contexto limpo, sem receber opinião de quem escreveu, e no máximo uma segunda revisão, só se houve bloqueantes. Esse limite é escolha nossa, para conter custo: no estudo, 6 novas revisões acharam bloqueantes mesmo depois de um relatório sem nenhum.
- [SpecBench](https://arxiv.org/html/2612.13254v1): das 611 execuções que passaram em 95% ou mais dos testes ocultos do benchmark, 84,9% ainda deixaram ao menos uma capacidade sem entregar ◐. A régua é rígida: basta um teste falhar para a capacidade não contar. Os autores observam que o agente para quando passam os testes que ele mesmo escreveu, ainda que o código esteja errado, e que as falhas se concentram onde componentes se encontram. **Aqui:** o verificador parte da spec antes de ler os testes, e design e tarefas tratam integração explicitamente.
- [Specification Before Generation](https://arxiv.org/abs/2609.23270): um preâmbulo de regras reduziu de 148 para 23 as violações dessas mesmas regras, em 250 pares de execuções com e sem ele. Em contagens mais rígidas, feitas depois, o efeito encolhe: de 87 para 23, de 56 para 22 e, na mais rígida, de 29 para 22, sem significância estatística. São achados de verificadores automáticos, não prova de que o código está correto. **Aqui:** as regras críticas são checadas por script, não só pedidas em texto.
- [Spec Kit Agents](https://arxiv.org/abs/2604.05278): acrescentar contexto do repositório e validação automática às etapas do fluxo subiu a nota de um modelo juiz de 3,51 para 3,66, numa escala de 1 a 5 (os "3%" do resumo são 0,15 sobre a nota máxima). O ganho não vem só do contexto: sozinho, ele levou a nota a 3,53, e só a validação, a 3,57. Na pequena avaliação humana do mesmo estudo, com 60 votos, a versão sem esse acréscimo foi preferida por 19 a 8, com 33 empates. Ganho modesto e não confirmado por pessoas.

## Quando não usar

Protótipo descartável, exploração para aprender, projeto pessoal curto e mudança óbvia. A recomendação de Piskala resume bem: usar o mínimo de especificação que elimine a ambiguidade no seu contexto.

## Como cada fonte foi lida

| Fonte | Leitura | Resultado da conferência |
| --- | --- | --- |
| Estudo de fluxo com gates | **Parcial:** original até a seção 4; o restante só em resumo automático | Números confirmados no original; faltava dizer que os 20 artefatos vêm de quatro projetos. Que os achados não foram validados como defeitos ◐ só aparece no resumo |
| SpecBench | **Parcial:** original até o início da seção 3; o restante só em resumo automático | 611 execuções e 84,9% ◐ **não confirmados no original**. Testes do próprio agente e falhas de integração confirmados |
| Specification Before Generation | **Parcial:** original até o início da seção V; o restante só em resumo automático | Todos os números citados confirmados no original |
| Spec Kit Agents | Texto completo | Corrigido: os 3% são da nota máxima, e o ganho não vem só do contexto |
| Technology Radar (OpenSpec) | Texto completo | Confirmado |
| Böckeler | Texto completo | Confirmado |
| Piskala | **Parcial:** original até a seção IX; o restante só em resumo automático | Confirmado no original. "Mudança óbvia", em [Quando não usar](#quando-não-usar), é critério nosso |
| Scrum.org | Texto completo | Corrigido: o texto critica tentar responder tudo de antemão, não "congelar" a spec |
| Spec Kit | README, `spec-driven.md`, guia rápido e modelos de `clarify` e `tasks` | Confirmado |
| Kiro | Páginas de specs, de features e de bugs | Confirmado |
| OpenSpec | README e código do pacote 2.5.0 no npm | Confirmado; o README não descreve a mesclagem nem a identificação pelo nome, o código sim |
| EARS | Texto completo | Confirmado |
