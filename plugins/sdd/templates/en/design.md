# Design: {{Title}}

<!-- Decisions and reasons, not pseudocode. If a section does not apply, delete it. -->

## Existing context

<!-- What already exists and will be reused, with real, verified paths. -->

- `{{path/to/file}}`: {{what it does and how it fits into this change}}

## Approach

{{How the solution works, at a high level}}

## Decisions

| Decision | Rejected alternatives | Why |
| --- | --- | --- |
| {{decision}} | {{alternative}} | {{reason}} |

## Data and contracts

{{Entities, schemas, endpoints or events that change, and compatibility with what already exists}}

## Integration points

<!-- Where components meet. This is where most mistakes happen: each point needs its own test. -->

- {{A → B: what travels between them and what happens when it fails}}

## Test strategy

{{Which scenarios are covered at which level, and with which command}}

## Risks and rollback

- {{Risk → mitigation or rollback plan}}

## Constitution compliance

<!-- One item per affected principle. A violation needs an explicit justification. -->

- {{Principle}}: {{complies | violates, because...}}
