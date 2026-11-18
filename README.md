# PrintLab Suite

**Calculate. Prepare. Produce.**

PrintLab Suite is a bilingual production workspace for the printing department. It will bring calculations, preparation tools, inventory workflows, die management, scanning, and production information into one coherent application while keeping the existing PrintLab and Papirlager applications operational during development.

## Current status

The branding, Operational Inventory MVP architecture, Slice 1 frontend foundation, Slice 2 trusted data foundation, and the reviewed Slice 3 access foundation are implemented locally. D-128 adds a free local password screen and protected account-creation path; its migration, JWT-protected Edge Function, SQL regressions, and real fake-user/AAL2 account-creation path are validated in the separate hosted development Supabase project. The reserved production project remains untouched.

- Approved: product name, supporting line, brand system, desktop-first layout, navigation direction, and overall visual language.
- Adjustable through approval: workflows, fields, terminology, permissions, Suite data models, and module behavior. Proven production calculations remain unchanged unless a specific difference is approved.
- Protected: PrintLab and Papirlager remain untouched and technically independent. Suite may inspect/copy source behavior and use owner-provided offline migration files, but never connects to or synchronizes with either application.

See [Project Status](docs/PROJECT-STATUS.md), [Decisions](docs/DECISIONS.md), [Development Standards](docs/DEVELOPMENT-STANDARDS.md), [Implementation Plan](docs/IMPLEMENTATION-PLAN.md), and [Roadmap](docs/ROADMAP.md) before making implementation changes.

## Application development

Requirements: Node.js and npm. Slice 1 was validated with Node.js `24.13.0` and npm `11.6.2`.

From the repository root:

```bash
npm install
npm run dev
```

The local application defaults to `http://localhost:5173/`. With a local ignored `.env.local`, the access adapter may connect only to the fake-data Supabase development project. It never connects to either legacy application or production data.

Validation commands:

```bash
npm run lint
npm test
npm run build
```

The production static build is generated in `build/`. This intentionally differs from `dist/`, which remains the protected approved prototype. See [Frontend architecture](docs/architecture/FRONTEND.md) for module and dependency boundaries.

## Prototype

The prototype is a buildless static site in `dist/` and includes:

- Dashboard
- Calculator workspace with an interactive label example
- Material inventory with search and filters
- Die library
- Simulated stock scanner
- English and Danish interface switching
- Light and dark themes
- Responsive desktop and mobile layouts

The privately published review build is:

https://printlab-suite-mockup.multimarketi-6480.chatgpt.site

## Local preview

On Windows, run the included preview script from the repository root:

```powershell
.\scripts\start-preview.ps1
```

The script requires Python 3 available as `python` or `py`, serves only the existing `dist/` directory, and defaults to `http://localhost:8080/`. Use `-Port 8081` to select another local port.

Alternatively, serve the `dist/` directory with any static web server. For example:

```bash
python -m http.server 8080 --directory dist
```

Then open `http://localhost:8080`.

## Repository structure

```text
PrintLab-Suite/
├── src/                       React/TypeScript application source
│   ├── app/                   Bootstrap, routing, providers, and shell
│   ├── domain/                Framework-independent rules and explicit units
│   ├── features/              Feature-owned application/UI code
│   └── shared/                Narrow reusable components and infrastructure
├── public/                    Brand Kit v1.1 runtime assets
├── build/                     Generated application build (Git-ignored)
├── .openai/hosting.json       Private prototype hosting configuration
├── brand/source/              Original supplied brand-kit archive
├── dist/                      Protected interactive HTML prototype
├── docs/                      Product, design, decisions, development standards, and planning records
├── package.json               Reproducible application commands and dependencies
└── README.md                  Project entry point
```

## Working agreement

1. Update the requirements and decision records before implementing a material workflow change.
2. Validate every real calculation against known department examples.
3. Never connect Suite to PrintLab or Papirlager. Source reuse and owner-provided offline migration files follow the documented independent, reversible process.
4. Never place production credentials, exports, customer data, or secrets in this repository.
5. Tag approved milestones so that decisions and prototypes can be recovered.
6. Follow `docs/DEVELOPMENT-STANDARDS.md` so modules, business rules, decisions, tests, and setup remain understandable to future developers.

