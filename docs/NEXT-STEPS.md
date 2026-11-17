# Next Steps

The Operational Inventory MVP requirements and local implementation architecture are approved. The active queue now follows `IMPLEMENTATION-PLAN.md`.

1. **Review and commit the D-125 governance update** — Make the mandatory plan reread, no-invention, and owner-approved-deviation rules durable before production source code begins.
2. **Reread the implementation plan and governing records** — Perform this checkpoint before starting or resuming every development task.
3. **Implement Slice 1 locally** — Scaffold React/TypeScript/Vite, establish the documented feature/domain/shared structure, configure strict build/lint/unit-test commands, and implement the branded responsive bilingual shell with fake content only.
4. **Validate Slice 1** — Run local automated checks and real desktop/phone browser workflows; report evidence and the complete diff before requesting the next commit.
5. **Proceed one reviewed slice at a time** — Local Supabase and every later external/staging/production action retain their separate approval gates; stop and ask before any uncovered material case or deviation.

Production setup details such as exact recipient addresses, the physical USB identity/location, secrets, staging connection, DNS, hosting, and deployment are intentionally not required for Slice 1 and remain outside Git.
