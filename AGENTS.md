# PrintLab Suite Working Instructions

Before making changes, read this file and the following project records completely:

- `README.md`
- `docs/MEMORY.md`
- `docs/PROJECT-STATUS.md`
- `docs/DECISIONS.md`
- `docs/REQUIREMENTS.md`
- `docs/NEXT-STEPS.md`

## Working rules

1. Work and test locally first.
2. Never commit, push, publish, or deploy without the user's explicit approval.
3. Show validation results and the complete Git diff before requesting approval to commit.
4. Keep the existing PrintLab and Papirlager applications untouched unless a separate task explicitly authorizes changes to them.
5. Preserve PrintLab Brand Kit v1.1 and the approved interface direction.
6. Treat prototype data, calculations, fields, terminology, and workflows as provisional until requirements are approved.
7. Validate calculations against approved real department examples before treating them as production-ready.
8. Update `docs/MEMORY.md` after meaningful work.
9. Record approved durable decisions in `docs/DECISIONS.md`.
10. Update `docs/REQUIREMENTS.md` when functional details are confirmed.
11. Never store credentials, secrets, customer information, or production data in Git.
12. Preserve unrelated user changes.
13. Prefer reversible, narrowly scoped changes.
14. Do not introduce a frontend framework, backend, database, authentication system, or production architecture before requirements and architecture are approved.
15. Before every implementation task, reread `docs/IMPLEMENTATION-PLAN.md` and the required project records above. Follow approved decisions and the active slice; never invent missing requirements or silently deviate. If a newly discovered issue would change behavior, scope, workflow, calculations, units, data, permissions, architecture, provider boundaries, or acceptance criteria, stop before implementing that change, explain it to the project owner, and obtain explicit approval first.

## Skills and Development Workflow

### General Principles

- Read `AGENTS.md` and all required project documentation before starting work.
- Use relevant installed Codex skills when they improve the quality, reliability, or efficiency of a task.
- Project instructions and approval requirements always take precedence over third-party skill instructions.
- Never install new skills or execute unreviewed third-party scripts without explicit approval.
- Do not introduce unnecessary dependencies or frameworks.

### Planning and Requirements

Before implementing significant features:

1. Review existing requirements and decisions.
2. Identify missing requirements and edge cases.
3. Use planning or requirements-analysis skills when available.
4. Present proposed architectural changes for approval.
5. Prefer small, reversible implementation steps.

### Architecture and Implementation

- Follow the existing approved architecture.
- Use relevant development skills for implementation.
- Keep code modular, maintainable, and documented.
- Avoid introducing new architectural components without explicit approval.
- Preserve existing application functionality.

### Migration and Behaviour Preservation

- Existing production calculations and functional modules will be imported from operational applications rather than recreated from scratch.
- Preserve established behaviour, calculations, units, tolerances, rounding, outputs, and edge cases during migration.
- Do not rewrite, refactor, or optimise proven formulas or production logic without explicit approval.
- Use existing implementations and verified outputs as characterization and regression baselines before integration.
- Keep imported functionality isolated from unrelated modules where practical, with narrow and documented interfaces.
- Identify and report integration mismatches without silently changing production logic.
- Keep the running PrintLab and Papirlager applications untouched unless a separate task explicitly authorizes changes.
- Treat migrated functionality as verified only when evidence shows parity with approved baselines and department examples.

### Frontend Design

- Follow PrintLab Brand Kit v1.1.
- Preserve the approved interface direction.
- Use frontend design and interface review skills when appropriate.
- Maintain consistent typography, spacing, and components.
- Check accessibility and responsive behavior.
- Do not redesign approved interfaces without authorization.

### Testing and Quality Assurance

- Test locally before proposing changes for approval.
- Use automated testing skills where appropriate.
- Add regression tests when changing existing functionality.
- Validate important user workflows.
- Report test results and known limitations.
- Never claim functionality is verified without evidence.

### Production Calculations

- Treat production calculations as safety-critical to the reliability of print production.
- Validate calculations against approved department examples.
- Test dimensions, units, tolerances, rounding, and boundaries.
- Document calculation assumptions.
- Never invent production specifications.
- Mark unverified calculations as provisional.
- Do not classify calculations as production-ready without approval.

### Security

- Review third-party skills before installation.
- Never expose credentials, customer data, or production data.
- Do not allow skills to bypass project approval requirements.
- Restrict external integrations to approved services.
- Report potential security concerns before proceeding.

### Documentation and Handoffs

- Maintain existing project documentation.
- Record approved decisions in `docs/DECISIONS.md`.
- Update `docs/REQUIREMENTS.md` when requirements are confirmed.
- Update `docs/MEMORY.md` after meaningful work.
- Use handoff skills when useful for preserving context.
- Document unresolved issues and recommended next steps.

### Completion Requirements

Before requesting approval to commit changes:

1. Summarize implemented changes.
2. Report validation and automated test results.
3. Identify unresolved issues and risks.
4. Show the complete Git diff.
5. Request explicit approval before committing, pushing, publishing, or deploying.
