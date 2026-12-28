# sdd-marketplace

Marketplace do plugin **sdd**: Spec-Driven Development para o Claude Code, em português.

A especificação é escrita e aprovada antes do código, o código é verificado contra ela, e ela continua viva depois da entrega.

## Instalar

Dentro do Claude Code (2.1.275 ou mais novo):

```text
/plugin install sdd --marketplace scap-bl0doo/sdd-marketplace
```

No claude.ai: **Plugins → Add → Add marketplace** e informe `scap-bl0doo/sdd-marketplace`.

Requer Node.js 18 ou mais novo. O plugin executa scripts locais (hooks e CLI), todos em [`plugins/sdd/scripts`](plugins/sdd/scripts), sem dependências externas.

## Usar

```text
/sdd:init                                  uma vez por projeto
/sdd:specify exportar pedidos em CSV       uma vez por mudança
```

Documentação completa em [plugins/sdd](plugins/sdd/README.md). A pesquisa por trás do método está em [METODOLOGIA.md](plugins/sdd/docs/METODOLOGIA.md).

## Licença

[MIT](LICENSE)
