# SDD: o que a pesquisa mostrou e como o plugin responde

Pesquisa feita em 28/12/2026. Os itens marcados com ◐ foram lidos só no resumo, em trechos de busca ou por extração parcial, não no texto completo.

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

O [Technology Radar da Thoughtworks](https://www.thoughtworks.com/radar/tools/openspec) pôs o OpenSpec em *Trial* em novembro de 2026, elogiando o uso em código existente, e lembra que manter a spec exige disciplina ◐.

## Críticas e respostas

| Problema relatado | Resposta no plugin |
| --- | --- |
| Um fluxo só para tudo: um bug pequeno virou 4 histórias e 16 critérios (Böckeler) | Triagem com trilhas, incluindo "não use SDD" |
| Excesso de markdown repetitivo para revisar (Böckeler) | No máximo 4 tipos de documento por mudança; o Claude resume em vez de colar |
| O agente ignora ou duplica o que já existe (Böckeler) | O design exige abrir cada arquivo citado, e o revisor confere |
| Vira [cascata](https://www.scrum.org/resources/blog/spec-driven-development-isnt-waterfall-unless-youre-using-it-way) quando a spec é congelada | Mudar a spec é normal: só pede nova aprovação |
| A spec se afasta do código (Piskala e outros) | Specs vivas, IDs nos testes e mesclagem no arquivamento |
| Spec errada gera código fielmente errado (Piskala) | Revisão independente antes da aprovação e premissas explícitas |

## O que a evidência diz

A evidência é promissora, mas ainda pequena. Não há base para prometer ganho de produtividade.

- [Estudo de fluxo com gates](https://arxiv.org/html/2611.05094v1): em 20 artefatos, 15 tiveram ao menos um achado bloqueante na primeira revisão. São 9 features, sem grupo de controle, e os autores avaliaram o próprio método ◐. **Aqui:** revisor em contexto limpo, sem receber opinião de quem escreveu, e no máximo uma segunda revisão.
- [SpecBench](https://arxiv.org/html/2612.13254v1): das execuções que passavam em 95% ou mais dos testes, 84,9% ainda deixavam alguma capacidade sem entregar. Os autores consideram testes escritos pelo próprio agente evidência fraca, e as falhas se concentram onde componentes se encontram ◐. **Aqui:** o verificador parte da spec antes de ler os testes, e design e tarefas tratam integração explicitamente.
- [Specification Before Generation](https://arxiv.org/abs/2609.23270): um preâmbulo de regras reduziu violações de 148 para 23 em 250 pares, mas o efeito encolheu bastante em contagens mais rígidas ◐. **Aqui:** as regras críticas são checadas por script, não só pedidas em texto.
- [Spec Kit Agents](https://arxiv.org/abs/2604.05278): dar contexto do repositório a cada etapa melhorou a qualidade em 3%, na avaliação de um modelo juiz ◐. Ganho real, porém modesto.

## Quando não usar

Protótipo descartável, exploração para aprender, projeto pessoal curto e mudança óbvia. A recomendação de Piskala resume bem: usar o mínimo de especificação que elimine a ambiguidade no seu contexto.
