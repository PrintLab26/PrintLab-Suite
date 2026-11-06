# PrintLab Suite

**Calculate. Prepare. Produce.**

PrintLab Suite is a planned bilingual production workspace for the printing department. It will bring calculations, preparation tools, inventory workflows, die management, scanning, and production information into one coherent application while keeping the existing PrintLab and Papirlager applications operational during development.

## Current status

The branding and overall interface direction are approved. The repository currently contains an interactive HTML design prototype; it is not the production application.

- Approved: product name, supporting line, brand system, desktop-first layout, navigation direction, and overall visual language.
- Adjustable: workflows, calculations, fields, terminology, permissions, data models, integrations, and module behavior.
- Protected: the existing PrintLab and Papirlager applications remain unchanged until a reviewed migration or integration step is approved.

See [Project Status](docs/PROJECT-STATUS.md), [Decisions](docs/DECISIONS.md), and [Roadmap](docs/ROADMAP.md) before making implementation changes.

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
├── .openai/hosting.json       Private prototype hosting configuration
├── brand/source/              Original supplied brand-kit archive
├── dist/                      Interactive HTML prototype
├── docs/                      Product, design, decisions, and planning records
└── README.md                  Project entry point
```

## Working agreement

1. Update the requirements and decision records before implementing a material workflow change.
2. Validate every real calculation against known department examples.
3. Introduce legacy-system connections through explicit, reversible integration steps.
4. Never place production credentials, exports, customer data, or secrets in this repository.
5. Tag approved milestones so that decisions and prototypes can be recovered.

