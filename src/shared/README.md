# Shared boundary

Reusable presentation primitives and narrowly scoped infrastructure live here. Shared modules must remain domain-neutral and must not become a dumping ground for feature-specific business behavior.

- `components`: accessible brand-aligned UI primitives.
- `i18n`: typed English/Danish message catalogues and language state.
- `theme`: approved light/dark theme state.
- `testing`: safe common test setup.
- `api/contracts`: provider-neutral backend interfaces; Supabase details stay in adapters.

Provider adapters, offline storage, and shared validation are introduced only in the implementation slices that approve them.
