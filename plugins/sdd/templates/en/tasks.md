# Tasks: {{Title}}

<!--
Format: - [ ] T001 [P] [ABC-001] Description (depends: T000)
[P]     can run in parallel: does not touch files of another open task
[INFRA] support work with no requirement of its own
Files: real paths, separated by commas. The code memory is built from them.
Each task fits in a short review and ends with something verifiable.
-->

- [ ] T001 [{{ABC-001}}] {{Failing test for ABC-001.1}}
  - Files: {{path}}
  - Verify: {{command and expected result}}
- [ ] T002 [{{ABC-001}}] {{Implementation}} (depends: T001)
  - Files: {{path}}
  - Verify: {{command and expected result}}
