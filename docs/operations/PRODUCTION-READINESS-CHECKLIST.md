# Production readiness checklist — preparation

This is a preparation checklist, not authorization to deploy, import real data,
or change production. Keep Development synthetic and the existing operational
applications independent until the separately approved cutover.

1. **Recovery decision:** The owner approved unencrypted files on an ordinary
   USB, understanding that authentication records and business data are readable
   by anyone with the drive (D-154). Keep the drive in controlled custody.
2. **Verify backup and restore:** Complete the backup using the agreed method,
   including database, authentication and Storage files. Demonstrate a full
   restore to an isolated non-production target; document evidence and fix any
   failure before accepting real data. A Docker-free portable PostgreSQL export
   and synthetic isolated restore have passed partial checks, including restored
   password/MFA, permissions and Storage. Normal owner-run retention and full
   application/integration acceptance remain outstanding; the existing USB set
   must be preserved. See `SYNTHETIC-AUTH-RESTORE-PLAN.md` for current evidence.
3. **Hosting:** The owner prefers GitHub Pages instead of the planned Vercel
   trial. Confirm its suitability and terms for this internal application;
   determine the intended Pages site, HTTPS, deployment permissions, frontend
   configuration, rollback and separate Supabase production backend. The
   browser bundle must contain no privileged keys. Review and approve the
   revised hosting decision before deployment. GitHub's published guidance says
   Pages sites should not be used for sensitive transactions such as sending
   passwords, and describes business and SaaS limitations. This password-based
   internal app needs an explicit suitability/security review; do not assume the
   restriction on commercial SaaS automatically applies to an internal app.
   Pages sites are generally public even when their source repository is private.
   References: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
   and https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
   A local Vite build with `--base /PrintLab-Suite/` succeeded and rewrote the
   HTML asset URLs, but the generated JavaScript still refers to root-level
   `/service-worker.js`, `/brand/printlab-small-dark.svg` and
   `/brand/printlab-app-icon.svg`. Those paths were corrected locally to use
   Vite's configured base. A `/PrintLab-Suite/` build and headless Edge test
   verified both brand images, worker registration, offline navigation and
   reload at desktop and mobile sizes. No provider requests or deployment were
   made. The intended site and production configuration remain undecided; both
   local test builds remain under the no-cleanup instruction.
4. **Review the production release:** Identify the reserved production project,
   exact source revision/build, migrations, functions and configuration; review
   identity, closed registration, owner access, MFA, secret custody, database
   security, Storage, recovery and email configuration. Do not copy synthetic
   identities or data into production.
5. **Accept the workflows:** Complete owner-led device, stock, offline,
   permission, import, QR and camera checks, plus email checks if alerts are
   needed. Rehearse production owner recovery as required by D-133.
6. **Approve release and cutover:** Present the exact release and evidence for
   separate owner approval; apply only the approved release, then follow the
   import/cutover guide. Leave existing operational systems intact until their
   separately approved cutover.

Current detailed acceptance gaps are in `MVP-ACCEPTANCE-EVIDENCE.md`; task 34,
task 35 and task 36 remain open.
The review-only release inventory and outstanding gates are summarized in
`RELEASE-REVIEW-DRAFT.md`; it does not authorize or identify a final release.
The unpublished fake-data phone preview and its open decisions are described in
`PHONE-PREVIEW-DRAFT.md`.
