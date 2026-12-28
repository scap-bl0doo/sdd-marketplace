# Tarefas: {{Título}}

<!--
Formato: - [ ] T001 [P] [ABC-001] Descrição (depende: T000)
[P]     pode rodar em paralelo: não toca arquivos de outra tarefa aberta
[INFRA] trabalho de suporte sem requisito próprio
Arquivos: caminhos reais, separados por vírgula. É deles que sai a memória do código.
Cada tarefa cabe numa revisão curta e termina com algo verificável.
-->

- [ ] T001 [{{ABC-001}}] {{Teste que falha para ABC-001.1}}
  - Arquivos: {{caminho}}
  - Verificar: {{comando e resultado esperado}}
- [ ] T002 [{{ABC-001}}] {{Implementação}} (depende: T001)
  - Arquivos: {{caminho}}
  - Verificar: {{comando e resultado esperado}}
