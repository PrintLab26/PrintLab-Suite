# Access domain

This module contains provider-neutral access decisions, including D-140 and
D-141. Ordinary operational work requires a named session everywhere; protected
permissions additionally require AAL2. Supabase login, TOTP, session storage, and
revocation transport belong to the infrastructure adapter.

D-128 password screening is implemented locally in the trusted server boundary
with the reviewed versioned list, predictable-pattern checks, and expected
PrintLab/company/user context. It deliberately makes no external password
screening request and does not claim to be an exhaustive live breach feed.
