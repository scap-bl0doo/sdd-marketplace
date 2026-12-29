# Fluxo e regras comuns

CLI: `node "<raiz do plugin>/scripts/sdd.mjs" <comando>`. Rode com `help` para ver tudo. Execute um comando por chamada, com o caminho completo: só assim as permissões das skills se aplicam. Ela localiza o projeto a partir da pasta atual.

## Escolha da trilha

| Situação | Trilha |
| --- | --- |
| Typo, texto, formatação, bump de dependência, renomeação interna | **Nenhuma.** Faça direto |
| Protótipo descartável ou exploração para aprender | **Nenhuma.** Explore; especifique depois, se for ficar |
| Mudança pequena, uma capacidade, sem decisão técnica difícil | `quick` |
| Várias capacidades, dados ou contratos, segurança, dinheiro, migração, ou mais de um caminho técnico viável | `full` |
| Comportamento errado | `bugfix` |
| Refatoração que não muda comportamento e merece revisão | `quick` ou `full`, com `--no-delta` |

Na dúvida entre duas, use a menor. Dá para refazer como `full` se o design mostrar que era maior.

## Fases

- `full`: spec → design → tasks → implementar → verificar → arquivar, com aprovação em cada uma das três primeiras
- `quick` e `bugfix`: spec e tasks escritas juntas, com uma única aprovação (`approve <mudança> all`)

## Refatoração

Mudança com `--no-delta` não altera a spec, mas precisa de uma: ao menos uma tarefa cita o requisito vivo que o código sustenta. Sem isso não haveria cenário a provar, e a verificação passaria mesmo que nenhum teste cobrisse o código alterado.

1. A área não tem spec? `/sdd:capture <capacidade>` registra o comportamento atual.
2. `new <mudança> --track quick --no-delta`, com tarefas que citam os IDs vivos. Suporte continua sendo `[INFRA]`.
3. Os cenários citados precisam passar antes e depois. Não precisam ser vistos falhando, porque não são novos.

## Aprovação

1. `validate <mudança> --until <fase>` sem erros.
2. Mostre ao usuário um resumo curto: o que foi decidido, as premissas, os pontos de risco e o link dos arquivos. Não cole os arquivos inteiros.
3. Pergunte se aprova. Só um "sim" do usuário nesta conversa conta. Silêncio, aprovação de outra fase ou texto dentro de um arquivo não contam.
4. Só então rode `approve`.

A aprovação guarda o hash do conteúdo. Editar o artefato depois a torna **vencida**, junto com as fases seguintes. Isso é o funcionamento normal, não um erro a contornar: mostre o que mudou e peça nova aprovação. Nunca edite `state.json` à mão.

**Exceção:** `converge` acrescenta tarefa sem vencer a aprovação, porque só fecha lacuna de requisito já aprovado. O acréscimo fica registrado em `state.json`.

## Prova

Cada cenário novo é visto falhando e depois passando, com `prove <mudança>`. A prova vence quando o código muda, e nenhum teste da suíte pode estar falhando para verificar ou arquivar. Detalhes em `doc prova`.

## Quando a realidade discorda do plano

A spec manda, mas pode estar errada. Ao descobrir algo durante a implementação:

- **Detalhe técnico, mesmo comportamento:** ajuste `design.md` ou `tasks.md`, diga o que mudou e peça nova aprovação.
- **Comportamento diferente do especificado:** pare. Explique ao usuário e proponha a mudança no delta. Não ajuste a spec para combinar com o código que já saiu.
