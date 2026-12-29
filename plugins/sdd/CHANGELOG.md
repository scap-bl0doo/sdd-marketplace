# Mudanças

## 0.3.0

### Corrigido

- Projeto com `language: en` recebia modelos, títulos e tarefas de convergência em português. Agora tudo o que o plugin grava em `sdd/` sai em inglês. Projetos em português não mudam.
- Refatorar uma área sem spec travava na aprovação: a skill mandava usar `--no-delta`, e a CLI exigia citar um requisito que não existia. O caminho agora está documentado (`/sdd:capture` antes, depois `--no-delta` citando os IDs capturados), e a mensagem de erro aponta para ele.
- Teste falhando sem ID de cenário no nome aparecia em `prove`, mas não impedia `mark-verified` nem `archive`. Agora qualquer teste falhando na última prova impede os dois.

### Mudou

- `--accept-gaps` não aceita mais teste falhando em requisito de outra mudança. Mudança verificada assim e ainda não arquivada volta para a verificação.
- `converge --gap` aceita também os nomes em inglês: `missing`, `partial` e `contradicts`.

### Ao atualizar da 0.2

- Projeto com `language: en` que já existe: os arquivos em português ficam como estão e continuam válidos. Só o que for criado daqui em diante sai em inglês.

## 0.2.0

### Novo

- **Prova por cenário** (`prove`): roda os testes, lê o relatório JUnit e registra que cada cenário novo falhou antes e passa agora.
- **Convergência** (`converge`): `/sdd:verify` transforma cada lacuna em tarefa e volta a implementar, até fechar.
- **Memória do código** (`why`): ao ler ou editar um arquivo, o Claude recebe os requisitos vivos que ele sustenta.

### Corrigido

- Teste pulado, ou ID citado só em comentário, contava como cenário testado.
- Código alterado depois da verificação podia ser arquivado sem nova conferência.

### Ao atualizar da 0.1

- Defina `testCommand` em `sdd/config.json` (exemplos: `doc prova`). Sem ele, a verificação só passa com `--accept-gaps`.
- Ponha o ID do cenário no nome do teste. Comentário não basta mais.
- Mudanças já verificadas e ainda não arquivadas voltam para a verificação.
