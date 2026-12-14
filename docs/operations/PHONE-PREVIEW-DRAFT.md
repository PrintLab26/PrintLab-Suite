# Fake-data phone preview — review draft

## HERMA phone preview published, 2026-12-14

- The owner subsequently signed in on their phone, scanned physical EAN `4016289176899` and confirmed the expected 333 mm TEST ONLY HERMA product appeared. Server checks showed no new movement. This single scan does not establish offline synchronization or scan reliability across labels and devices.
- At the owner's request, a fresh fake-Development static build was published to the existing public `codex/phone-preview` GitHub Pages branch as commit `28e6d26d38685445e46068900a4fc5dce4335217`; GitHub `main` and production were not changed. The 11 served build files matched the local build byte-for-byte, the Pages URL returned 200, and the fake-Development username-login preflight accepted `https://printlab26.github.io`.
- The local build targeted `wfthuzatvwvcfyszyogu`; local Vitest suite passed 175 tests. Publication updates the public static build, not the source branch: the workspace still contains numerous local changes that were not synced to GitHub. Live phone sign-in, actual HERMA camera decoding and acceptance remain to be verified. Preserve existing browser storage and drafts; do not clear them.

## Pick and navigation update prepared, 2026-12-04

- The owner approved publication. Commit
  `b42b40a2ec414738c5c6e999d3db36a32f1bf551` was pushed to the preview branch;
  `main` remained at `a5bd9edd9720410ec2f71020e24be65e89b51f07`. After Pages
  propagated, all 11 served app files matched the approved artifact over HTTPS.
  A 375-pixel headless check of the published site passed the mocked scanner,
  Pick/Receive workflow, selector layout and navigation checks. The first file
  check reached the prior HTML while Pages was updating; the later check passed.
  The owner subsequently reported the Pick form and bottom navigation look good
  on their phone. This did not verify a new Pick movement. Development settings,
  synthetic data and production were not changed during publication.

- An unpublished 12-file artifact is prepared at `tmp/phone-preview-pick-nav-update`,
  with hashes in `tmp/phone-preview-pick-nav-manifest.txt`. Its complete
  binary-capable diff against preview commit `c2373c3b5c461eccc3b6c38701df312843d14d4c`
  is `tmp/phone-preview-pick-nav-update.patch` (SHA-256
  `176EAB797D00665A55A359E325D76AA8FC03D221217911D8CC37D5559ECD36DE`).
  All 12 entries in the separate review index match the tested artifact.
- The compiled JavaScript adds only the `pick-form` class; CSS also reserves
  space for mobile navigation and increases link touch height. New hashed JS/CSS
  assets replace two old paths, and HTML and worker cache references change;
  eight other files match. Existing worker activation rotates old shell caches.
- The exact artifact passed mocked Receive/Pick layout tests at 320 and 375 px,
  English/Danish navigation spacing and touch-height checks at 320, 375 and
  430 px, and local project-path offline shell and branding tests. It points
  only to fake Development; a limited secret-key-pattern scan is not a full
  security audit. It has not been published or tested on the owner's phone.

## Approved preview published, 2026-12-04

- Following the owner's explicit approval, the 12 reviewed static files were
  committed as `bc2a237463420bc66bdb47af76f679b54ec14211` on the orphan branch
  `codex/phone-preview` and published from its root at
  `https://printlab26.github.io/PrintLab-Suite/`. Pages reports HTTPS enforced.
  GitHub `main` remained at `a5bd9edd9720410ec2f71020e24be65e89b51f07`.
- Fake Development's shared allowed origins were set to the four local defaults
  plus `https://printlab26.github.io`, as approved. Preflights accepted all five
  and did not accept an unrelated origin. No email or production setting was
  changed. This does not limit the origin to the project path.
- The HTTPS site returned 200; all 11 served app files matched the reviewed
  artifact. A headless mobile-sized Edge session loaded the sign-in screen,
  brand image and service worker without entering credentials. Phone camera,
  actual authenticated preview use and full task 36 acceptance remain open.

## Receive layout update prepared, 2026-12-04

- The owner subsequently approved publishing this update. Commit
  `c2373c3b5c461eccc3b6c38701df312843d14d4c` was pushed to
  `codex/phone-preview`; `main` remained at
  `a5bd9edd9720410ec2f71020e24be65e89b51f07`. All 11 served app files matched
  the approved artifact over HTTPS. A 375-pixel headless test of the published
  preview passed the mocked scanner, Receive form layout and confirmation flow.
  The owner's phone retest remains outstanding; no Development settings,
  synthetic data or production settings were changed for this publication.

- The owner's phone showed cramped Receive labels. A new fake-Development
  project-path artifact is at `tmp/phone-preview-layout-update`; its 12-file
  hash inventory is `tmp/phone-preview-layout-update-manifest.txt`. The complete
  binary-capable diff against published commit `bc2a237463420bc66bdb47af76f679b54ec14211`
  is `tmp/phone-preview-layout-update.patch`, SHA-256
  `BE387B072F8AEA6D7D145CC583DBF708883006DBA8B2652897B085BB2E61419C`.
- The generated CSS and JavaScript asset filenames change; HTML references and
  the service-worker cache definition update accordingly. The compiled JS
  differs only by adding the `receive-form` class; CSS changes style those
  fields. Eight files are unchanged. Updating the preview branch removes its
  two old hashed asset paths and replaces them with the new ones; the existing
  worker also rotates old shell caches when clients activate the new worker.
- The exact artifact passed local mocked Receive/Pick layout tests at 375×812
  and 320×812, and project-path offline shell and brand checks. It references
  only fake Development; a limited secret-key-pattern scan found no matches,
  which is not a full security audit. It has not been published or tested on
  the owner's phone. No Development settings or database records were changed.

The owner approved the synthetic preview and origin change recorded above.
This document does not authorize further Development changes, production release
or cleanup. Keep all existing USB backups and test artifacts.

## Proposed preview

- Candidate host: the existing public `PrintLab26/PrintLab-Suite` repository,
  using a GitHub Pages project site. A typical
  project URL would be `https://printlab26.github.io/PrintLab-Suite/`, but the
  actual Pages configuration and URL have not been verified.
- The connected account has repository administrator permission. The owner made
  the repository public; the GitHub repository metadata reports Pages disabled.
  On 2026-12-04 GitHub listed only the `main` branch. Recheck before any action.
- GitHub states that Pages from private repositories requires an eligible paid
  plan and that Pages sites are generally public even with a private repository.
  GitHub advises against using Pages for sensitive transactions such as password
  entry. This preview would contain fake data and test credentials only, but the
  hosting suitability and public exposure still need an owner decision.
  https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
  https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- The preview must use only fake Development `wfthuzatvwvcfyszyogu`, the public
  client key, fake accounts and synthetic labels. Never include a service role
  key or use the quarantined production project. Confirm closed signup and
  protected access before publishing. Do not enable email delivery.
- Development has no `PRINTLAB_ALLOWED_ORIGINS` secret as of 2026-12-04; the
  login function therefore uses its local-only defaults. After the exact HTTPS
  origin is established, adding that one origin while preserving the four local
  defaults requires separately approved Development configuration. This change
  would affect the other functions sharing that origin setting as well. Check
  CORS and authentication on the exact deployed origin; never allow a wildcard.

## Prepared local artifact and remaining review

- On 2026-12-04, a local build with base `/PrintLab-Suite/` was prepared at
  `tmp/phone-preview-5aff3f7b-598c-4e98-a704-6d00ce6bbf33`. Its observed Supabase
  URL was only fake Development. A limited scan found no credential-shaped
  `sb_secret_` value or privileged-role JWT; this is not a full secret audit.
  Build passed with a large-bundle warning. The earlier project-path offline
  shell and brand-image headless checks passed, but this exact build has not
  been published or tested on a phone.
- The working tree has substantial uncommitted changes. Before any commit,
  push or publish, review the complete changes and exact artifact, secret scan,
  account plan, potential charges, chosen URL, exposure, CORS change, tester
  access and removal plan. Obtain the distinct required owner approvals. A
  preview decision does not approve production hosting or release.
- On a separately approved fake-data preview, test phone camera permissions,
  printed synthetic QR label, movement review and confirmation, duplicate
  protection and history. Record results; do not mark task 36 complete based
  solely on a successful camera scan.

## Review update, 2026-12-04

- Proposed narrow publishing candidate: the 12 files in the local preview
  artifact, including an empty `.nojekyll`, on a new dedicated Pages branch.
  File names, byte counts and SHA-256 hashes are in the local ignored file
  `tmp/phone-preview-review-manifest.txt`. No branch, commit or deployment exists
  yet. The preview-only branch would make the built files public; it would not
  commit or publish the rest of the uncommitted source tree. Exact branch setup
  and publishing source require review and approval before any write.
- The working tree includes 35 modified tracked files and 282 untracked files,
  including 11 files in `.codex-hosting-check`. Tracked changes are captured in
  local `tmp/phone-preview-tracked-changes.patch`, and untracked paths in
  `tmp/phone-preview-untracked-files.txt`; the latter is an inventory, not a
  complete diff of untracked content. No source commit is proposed or approved.
- The exact artifact passed local headless project-path offline shell and brand
  image checks at desktop and mobile viewport sizes. Development public signup
  was disabled and anonymous sign-in disabled at the read-only settings check.
  A limited scan of changed/untracked files found no private-key headers, common
  GitHub token shapes, Supabase secret-key shapes or AWS access-key shapes;
  this does not exclude other secrets, personal data or binary-file content.
- A candidate Development origin setting would retain the four current defaults
  and add exactly `https://printlab26.github.io` if that is the confirmed site
  origin. It affects all functions using that setting and requires separate
  approval. No setting, GitHub branch or deployment was changed during review.

## Exact candidate for approval, 2026-12-04

- Prepared a separate local scratch index for a new orphan branch named
  `codex/phone-preview`. No commit or branch has been created. The complete
  binary-capable staged diff is `tmp/phone-preview-commit-diff.patch`; its
  SHA-256 is `0B3B299F49D2C2E85922A311E3EF93292F62CE1CD7669B47793A2E21D975F830`.
  All 12 staged files were compared byte-for-byte with the reviewed artifact.
  The candidate contains no other source changes and does not change `main`.
- After separate approval, propose committing those 12 files to the new branch,
  pushing it, configuring Pages to publish from its root, and enforcing HTTPS.
  Recheck branch absence and Pages configuration before the write. The expected
  site URL is `https://printlab26.github.io/PrintLab-Suite/`; verify the actual
  URL and Pages deployment after publication. Do not copy secrets into Git.
- A separate approved fake-Development configuration change would set
  `PRINTLAB_ALLOWED_ORIGINS` to the following complete comma-separated list:
  `http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,https://printlab26.github.io`.
  This preserves the local defaults and affects all functions reading that
  setting. Recheck that no custom setting exists immediately before changing it;
  stop if it does. Verify the candidate origin with a CORS preflight afterward.
  The current read-only preflight returned HTTP 200 but allowed only
  `http://127.0.0.1:5173`, so browser sign-in from Pages is currently blocked.
- Development's public signup remained disabled and anonymous sign-in disabled
  during read-only verification. The exact local artifact passed headless
  offline shell and branding checks; a limited credential-pattern scan is not a
  complete audit. GitHub advises against Pages for sensitive transactions. Use
  fake data and fake accounts only, and do not assume public hosting grants
  authorized access to data. Preview removal, test-account handling, and any
  subsequent real-data/production release require separate review and approval.
