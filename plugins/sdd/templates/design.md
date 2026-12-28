# Design: {{Título}}

<!-- Decisões e porquês, não pseudocódigo. Se uma seção não se aplica, apague. -->

## Contexto encontrado

<!-- O que já existe e será reutilizado, com caminhos reais e verificados. -->

- `{{caminho/arquivo}}`: {{o que faz e como entra nesta mudança}}

## Abordagem

{{Como a solução funciona, em alto nível}}

## Decisões

| Decisão | Alternativas descartadas | Por quê |
| --- | --- | --- |
| {{decisão}} | {{alternativa}} | {{motivo}} |

## Dados e contratos

{{Entidades, esquemas, endpoints ou eventos que mudam, e a compatibilidade com o que já existe}}

## Pontos de integração

<!-- Onde os componentes se encontram. É aqui que mais se erra: cada ponto pede um teste próprio. -->

- {{A → B: o que trafega e o que acontece quando falha}}

## Estratégia de testes

{{Que cenários são cobertos em que nível, e com que comando}}

## Riscos e reversão

- {{Risco → mitigação ou plano de volta}}

## Conformidade com a constituição

<!-- Um item por princípio afetado. Violação exige justificativa explícita. -->

- {{Princípio}}: {{atende | viola, porque...}}
