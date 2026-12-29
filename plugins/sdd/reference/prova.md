# Prova por cenário

`prove <mudança>` roda os testes do projeto, lê o relatório e registra o resultado de cada cenário em `evidence.json`.

## Configurar

Em `sdd/config.json`:

- `testCommand`: comando que roda **a suíte inteira** e gera um relatório JUnit XML.
- `testReport`: onde o relatório é gravado. Aceita glob. Padrão: `sdd/.cache/junit.xml`, que não vai para o Git.

| Ferramenta | `testCommand` |
| --- | --- |
| Node | `node --test --test-reporter=junit --test-reporter-destination=sdd/.cache/junit.xml` |
| Vitest | `npx vitest run --reporter=junit --outputFile=sdd/.cache/junit.xml` |
| Jest | `npx jest --reporters=jest-junit`, com `testReport` em `junit.xml` (requer o pacote `jest-junit`) |
| pytest | `pytest --junitxml=sdd/.cache/junit.xml` |
| PHPUnit, Pest | `vendor/bin/phpunit --log-junit sdd/.cache/junit.xml` |
| Go | `gotestsum --junitfile sdd/.cache/junit.xml` |
| Maven | `mvn test`, com `testReport` em `target/surefire-reports/*.xml` |
| Gradle | `./gradlew cleanTest test`, com `testReport` em `build/test-results/test/*.xml` |
| .NET | `dotnet test` com um logger JUnit (pacote `JunitXml.TestLogger`) |

São pontos de partida: confira na versão instalada, rodando. Pacote novo só com a concordância do usuário. Várias suítes? Aponte para um script do projeto que rode todas.

## Citar o cenário

O ID precisa estar no **nome** do teste, ou do grupo que o contém: `AUTH-001.1`, ou `AUTH_001_1` em nome de função. Comentário não aparece no relatório.

## Estados

| Estado | Significa | O que fazer |
| --- | --- | --- |
| provado | falhou antes e passa agora | nada |
| manual | só uma pessoa confere | pedir ao usuário |
| FALHANDO | o teste falha | normal antes de implementar; corrigir depois |
| SEM TESTE | nenhum teste executado cita o ID | escrever o teste, ou pôr o ID no nome |
| PULADO | o teste existe e não rodou | reativar |
| SEM FALHA | passou sem nunca ter falhado | quebrar o código de propósito, rodar `prove`, desfazer e rodar de novo |

Só cenário novo ou alterado precisa ser visto falhando. Se o módulo ainda não existe, crie o esqueleto antes: erro de importação não registra vermelho, porque o cenário nem rodou.

## Regras

- A prova vence quando o código muda. Arquivos em `guardIgnore` e em `sdd/` não contam.
- `--only "<filtro>"` acrescenta o filtro ao comando, para rodadas rápidas. Registra vermelho, mas a prova final exige a suíte inteira.
- Teste falhando em requisito de outra mudança aparece como REGRESSÃO.
- Qualquer teste falhando na suíte impede `mark-verified` e `archive`, mesmo sem citar um cenário. `--accept-gaps` não libera. Os nomes aparecem em "Testes falhando".
- A prova mostra que o teste falhou e depois passou. Se ele afirma o que o cenário diz, quem julga é o agente `verifier`.
