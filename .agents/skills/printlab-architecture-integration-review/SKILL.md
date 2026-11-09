---
name: printlab-architecture-integration-review
description: Review PrintLab Suite architecture, module boundaries, and proposed integration or migration of existing PrintLab/Papirlager functionality. Use before architectural decisions or importing legacy behavior.
---

# PrintLab Architecture and Integration Review

Read `AGENTS.md`, `README.md`, and all project records required by `AGENTS.md` before starting.

## Review workflow

1. Identify the proposed module, responsibility, inputs, outputs, dependencies, data ownership, failure boundaries, and integration points.
2. Separate approved requirements and architecture from provisional assumptions.
3. Prefer narrow interfaces, reversible steps, and isolation from unrelated modules.
4. For existing operational functionality, inventory the implementation and verified outputs without modifying the running PrintLab or Papirlager applications.
5. Define characterization and regression baselines before migration. Preserve established behavior, calculations, units, tolerances, rounding, and edge cases.
6. Identify compatibility, data-contract, security, observability, rollout, and rollback concerns.
7. Present architectural changes and unresolved decisions for approval before implementation.

Do not invent production specifications, rewrite or optimize proven formulas, silently repair integration mismatches, or introduce a frontend framework, backend, database, authentication system, or production architecture before approval.

Output: scope, evidence, approved constraints, proposed boundaries, migration strategy, regression baseline, risks, open decisions, and smallest reversible next step.
