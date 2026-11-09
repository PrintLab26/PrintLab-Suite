---
name: printlab-workflow-regression
description: Plan and execute local PrintLab Suite workflow and regression tests, including behavior-preservation baselines for migrated operational functionality.
---

# PrintLab Workflow and Regression Testing

Read `AGENTS.md` and all required project records before testing. Use the global `webapp-testing` skill for browser mechanics when useful.

## Test workflow

1. Define the approved workflow, roles, preconditions, test data boundary, expected outcomes, and evidence source.
2. Mark unapproved requirements and prototype behavior as provisional; do not convert them silently into acceptance criteria.
3. Use synthetic or explicitly approved examples only. Never use credentials, customer data, or production data.
4. Test locally through the real user path, including relevant happy paths, validation failures, boundary values, units, rounding, responsive layouts, keyboard behavior, and browser console errors.
5. When functionality comes from an operational application, capture verified inputs and outputs as characterization baselines before integration. Compare the migrated module without modifying the source application or changing proven logic.
6. Record exact commands, URL, environment, steps, expected/actual results, screenshots/logs, and limitations.
7. Add or recommend regression coverage proportional to the change. Do not claim verification without evidence.

Stop and report discrepancies in production calculations or imported behavior. Do not repair, optimize, reinterpret, or classify calculations as production-ready without explicit approval and approved department examples.

Output: test matrix, environment, results, evidence, regressions, provisional areas, risks, and next recommended check.
