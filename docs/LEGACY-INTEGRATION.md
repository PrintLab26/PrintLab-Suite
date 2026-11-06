# Legacy Applications and Integration Boundaries

## Existing systems

### PrintLab

- Reference URL: https://madfox88.github.io/PrintLab-App/
- Current position: published and working
- Protection rule: no changes from this project without a separately approved task

### Papirlager

- Reference URL: https://bryhl.com/dev/plab/admin/dashboard.php
- Current position: existing operational application
- Protection rule: no changes from this project without a separately approved task

## Integration policy

The new suite must not assume that visual similarity reveals the underlying data model or workflow. Integration choices will be based on verified technical access and department requirements.

Before any connection is implemented, record:

- System owner and technical contact
- Hosting and technology details
- Data entities and authoritative owner
- Stable identifiers
- Available API, export, import, or database interfaces
- Authentication and secret handling
- Read-only versus write permissions
- Synchronization and conflict rules
- Test environment and representative test data
- Monitoring, failure handling, and support ownership
- Backup, rollback, and disconnect procedure

## Safe migration sequence

1. Document the current workflow and data ownership.
2. Validate read-only access using non-production or sanitized data.
3. Compare suite results with existing system results.
4. Pilot one bounded workflow with named users.
5. Add write operations only after reconciliation and rollback tests.
6. Retire a legacy capability only through a separate approved decision.

