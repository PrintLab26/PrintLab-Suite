# PrintLab Suite Development Standards

Status: Approved under D-095 on 2026-11-16 and reinforced by D-125 on 2026-11-17. Apply them with the approved architecture and active implementation slice.

## Purpose

Code must be straightforward for a future developer to locate, understand, test, adjust, and extend. Working behavior alone is not sufficient; business intent, safety boundaries, provenance, and verification must travel with the implementation.

## Plan adherence and change control

- Before starting or resuming implementation, reread the current implementation plan and mandatory project records listed in `AGENTS.md`.
- Trace each implementation task to an approved slice, requirement, and durable decision. If no approved source exists for a material behavior, do not invent one.
- Treat an uncovered edge case, conflicting instruction, missing production value, or requested architectural deviation as a decision point when it can affect user-visible behavior, calculations, units, data, permissions, provider boundaries, recovery, or acceptance evidence.
- Stop before implementing such a decision point, report the evidence and practical options to the project owner, obtain explicit approval, and update the governing records before resuming.
- Ordinary code-level choices that do not change approved behavior or architecture remain implementation details, but they must stay simple, reversible, documented where non-obvious, and within the active slice.

## Organization

- Group production code by clear domain or application responsibility, such as calculations, material inventory, die library, dashboard, identity, notifications, and offline migration.
- Give each module one understandable responsibility and a narrow documented public interface.
- Keep domain rules separate from presentation, storage, transport, and provider-specific code where the approved architecture allows.
- Avoid generic dumping grounds such as oversized `utils`, `helpers`, or `common` modules containing unrelated behavior.
- Do not introduce hidden cross-module state or dependencies. Record intentional dependencies in the module documentation.
- Store configuration separately from business logic. Never hide production rules in unexplained UI values or provider settings.

## Module documentation

Each production module must document, in its code or a nearby module README:

- its purpose and responsibilities;
- what it explicitly does not own;
- inputs, outputs, units, validation, and errors;
- owned data and external/provider dependencies;
- permissions and audit events;
- important failure and recovery behavior;
- applicable decisions and requirements;
- tests and approved regression examples; and
- operational or migration notes needed to change it safely.

## Naming, units, and contracts

- Use descriptive domain names instead of abbreviations that require guesswork.
- Include units in names or types where confusion is possible, for example `widthMm`, `rollLengthM`, and `containerWeightKg`.
- Replace unexplained literals with named constants or approved configuration, including their unit and business reason.
- Define and document module interfaces, request/response shapes, stored-record schemas, state transitions, and validation rules.
- Validate data at system and module boundaries. Never silently coerce, guess, or discard operational data.
- Keep user-facing terminology aligned with approved English/Danish product language while allowing implementation names to identify legacy provenance where required.

## Comments and explanations

- Prefer clear structure and naming for explaining what code does.
- Add comments for why a rule exists, non-obvious calculations, production constraints, edge cases, security boundaries, and deliberate legacy compatibility.
- Reference a decision such as `D-040` or `D-090` where the code enforces a durable rule that may otherwise look unnecessary.
- Do not comment every trivial line or repeat the syntax in prose. Such comments obscure important explanations and become inaccurate.
- Update or remove a comment whenever the behavior it describes changes.

## Calculations and copied legacy behavior

Every copied or adapted legacy module must record:

- source application;
- exact commit/revision or dated snapshot;
- original files, functions, or components used;
- approved characterization and regression cases;
- intentional Suite differences and their decision references; and
- the date and evidence of the latest parity validation.

Copied modules never auto-update from PrintLab or Papirlager. Proven formulas, units, tolerances, rounding, outputs, and edge cases remain unchanged unless a specific difference is approved. Keep calculation logic isolated from interface formatting where practical, without refactoring behavior in a way that changes the baseline.

## Tests and verification

- Add proportionate automated tests for domain rules, validation, permissions, state transitions, and failure behavior.
- Preserve approved regression cases for migrated calculations and workflows.
- Test important workflows end to end across the relevant interface, application logic, persistence boundary, and resulting history/audit record.
- Name tests by business behavior and expected result rather than internal method names alone.
- Never mark a migrated feature verified without recorded evidence against the approved baseline.

## Errors, audit, and operations

- Errors shown to users must explain what failed and the safe next action without exposing secrets or internal stack details.
- Log enough structured context to diagnose failures while excluding credentials, secrets, customer data, and unnecessary production data.
- Keep operational history and security audit responsibilities separate where required by approved decisions.
- Document retry, idempotency, recovery, backup, and restoration behavior when the architecture introduces them.

## Developer handoff documentation

As production implementation begins, maintain:

- local setup and validation commands;
- repository and module map;
- approved architecture and dependency boundaries;
- configuration and secret-management guide without secret values;
- data schema/contracts and migration procedures;
- deployment, backup, restore, monitoring, and rollback guides;
- troubleshooting guidance for expected failures; and
- a record of known limitations and deferred decisions.

## Definition of done

A feature is not complete until:

1. its behavior matches approved requirements and decisions;
2. code is placed in the correct module with a clear interface;
3. names, units, validation, permissions, and failure behavior are explicit;
4. non-obvious business reasoning and provenance are documented;
5. relevant automated and workflow/regression tests pass;
6. developer and operational documentation is updated; and
7. the complete diff and validation evidence are reviewed before commit approval.
