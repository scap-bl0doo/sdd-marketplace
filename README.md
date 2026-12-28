<h1 align="center">sdd</h1>

<p align="center">
  <strong>Spec-Driven Development para o Claude Code, em português.</strong><br>
  Primeiro a especificação, depois o código, e um verifica o outro.
</p>

<p align="center">
  <img src="assets/fluxo.gif" width="800" alt="Animação: o mascote do Claude Code percorre as etapas especificar, aprovar, implementar, verificar e arquivar. Na etapa aprovar, espera diante de uma cancela até a pessoa responder sim.">
</p>

<p align="center">
  <a href="#instalar">Instalar</a> ·
  <a href="#primeiros-passos">Primeiros passos</a> ·
  <a href="#o-tamanho-certo-de-processo">Trilhas</a> ·
  <a href="#comandos">Comandos</a> ·
  <a href="plugins/sdd/README.md">Documentação</a>
</p>

## Instalar

Dentro do Claude Code 2.1.275 ou mais novo, com Node.js 18+ no PATH:

```text
/plugin install sdd --marketplace scap-bl0doo/sdd-marketplace
```

<details>
<summary>Pelo claude.ai</summary>

Em **Plugins → Add → Add marketplace**, informe `scap-bl0doo/sdd-marketplace`.

</details>

## Primeiros passos

```text
/sdd:init                                  uma vez por projeto
/sdd:specify exportar pedidos em CSV       uma vez por mudança
/sdd:fix o total ignora o desconto         quando algo está errado
```

O plugin sempre indica o próximo comando. Para se localizar, use `/sdd:status`.

## O tamanho certo de processo

Um typo não precisa de especificação, e uma mudança em pagamentos precisa. O `/sdd:specify` avalia o pedido e escolhe a trilha.

<p align="center">
  <img src="assets/trilhas.png" width="860" alt="As quatro trilhas. Sem SDD: fazer direto. Quick: spec e tarefas, uma aprovação, implementar, verificar, arquivar. Full: aprovação separada para spec, design e tarefas, depois implementar, verificar, arquivar. Bugfix: causa e tarefas, uma aprovação, corrigir, verificar, arquivar.">
</p>

Se você editar algo já aprovado, a aprovação vence e o plugin pede outra.

## Do requisito ao teste

Cada cenário tem um ID, e esse ID acompanha a tarefa e o teste.

<p align="center">
  <img src="assets/rastreabilidade.png" width="860" alt="O cenário CART-001.6 em spec.md, a tarefa T001 que cita CART-001 em tasks.md e o teste chamado CART-001.6 em cart.test.js.">
</p>

O plugin roda os testes e registra a **prova**: o cenário falhou antes e passa agora. Teste pulado não conta, e a prova vence se o código mudar.

Ao arquivar, a mudança entra nas **specs vivas**, que descrevem o que o sistema faz hoje.

## O código lembra por que existe

Quando o Claude abre um arquivo que sustenta requisitos já entregues, ele recebe este aviso:

```text
SDD: src/cart.js sustenta comportamento já especificado:
- CART-001 Cupom de desconto: QUANDO houver cupom válido, o sistema DEVE descontar o valor do total.
Preserve essas regras ao editar. Se o pedido quebra alguma, avise o usuário ANTES de editar.
```

## Comandos

| Etapa | Comando | O que faz |
| --- | --- | --- |
| **Preparar** | `/sdd:init` | Cria a pasta `sdd/` e os princípios do projeto |
| | `/sdd:capture` | Documenta o comportamento de código que já existe |
| **Definir** | `/sdd:specify` | Escolhe a trilha e escreve a proposta e a spec |
| | `/sdd:clarify` | Resolve ambiguidades com até 5 perguntas |
| | `/sdd:design` | Registra as decisões técnicas |
| | `/sdd:tasks` | Divide em tarefas verificáveis |
| **Construir** | `/sdd:implement` | Executa as tarefas aprovadas |
| | `/sdd:fix` | Corrige um bug a partir da causa raiz |
| **Conferir** | `/sdd:review` | Revisa os artefatos com um agente independente |
| | `/sdd:verify` | Prova cada cenário e fecha as lacunas |
| | `/sdd:archive` | Atualiza as specs vivas |
| **Consultar** | `/sdd:status` | Mostra onde cada mudança está |
| | `/sdd:guide` | Tira dúvidas sobre o método |

## Bom saber

- **O que roda na sua máquina:** hooks e uma CLI em Node, sem dependências externas. O código está em [`plugins/sdd/scripts`](plugins/sdd/scripts).
- **Limites:** o script prova que o teste falhou e depois passou, não que ele afirma a coisa certa. Veja [o que é e o que não é garantido](plugins/sdd/README.md#o-que-é-garantido-por-script).
- **Pesquisa:** as fontes, as críticas ao SDD e a evidência disponível estão em [METODOLOGIA.md](plugins/sdd/docs/METODOLOGIA.md).

---

<sub>Licença [MIT](LICENSE) para o código. Projeto independente, sem afiliação com a Anthropic. Claude, Claude Code e seu mascote pertencem à Anthropic; o desenho aqui é uma recriação de fã.</sub>
