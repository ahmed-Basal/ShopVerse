# ShopVerse Spec Kit (`.specify`)

This directory is the **Spec-Driven Development (SDD)** control center for **ShopVerse**, organized according to the [GitHub Spec Kit](https://github.com/github/spec-kit) standard.

---

## Directory Layout

```text
.specify/
├── README.md                                  # This index & workflow guide
├── memory/
│   └── constitution.md                        # Non-negotiable engineering, security, architecture & UI principles
├── templates/
│   ├── spec-template.md                       # Template for writing new feature specifications
│   ├── plan-template.md                       # Template for technical plans + Constitution Check
│   └── tasks-template.md                      # Template for atomic execution checklists
└── specs/
    ├── 000-shopverse-platform/                # Complete as-built system baseline & architecture
    │   ├── spec.md                            # Full product specification (Storefront, Auth, Customer, Admin)
    │   ├── data-model.md                      # PostgreSQL/Prisma ERD, schema inventory & target evolution
    │   ├── plan.md                            # Architecture, tech stack, SSR/API topology & Constitution Check
    │   ├── contracts/
    │   │   └── api-contracts.md               # All 61 REST & SSE endpoints, auth/RBAC matrix & known defects
    │   └── tasks.md                           # Master roadmap linking specs 001–005
    ├── 001-security-hardening-and-auth/       # [P0] Security fixes, auth lifecycle, RBAC & validation hardening
    ├── 002-commerce-integrity-and-orders/     # [P0/P1] Atomic inventory, order state machine, Stripe & checkout parity
    ├── 003-backend-to-frontend-parity/        # [P1] Frontend UI for existing backend APIs + UI/CSS/RBAC bug fixes
    ├── 004-storefront-ux-and-discovery/       # [P2] Faceted filters, pagination, variants, dark mode, i18n/RTL, SEO
    └── 005-production-ops-and-observability/  # [P2/P3] Dead-code cleanup, Redis/BullMQ/Pino/Metrics, Docker, CI, tests, analytics
```

---

## How to Use This Spec Kit

1. **Read `memory/constitution.md` first** before designing or implementing any change. Every technical plan must pass the **Constitution Check**.
2. **Reference `specs/000-shopverse-platform/`** as the canonical source of truth for the current ShopVerse domain, schema, and 61-endpoint API surface.
3. **Execute features in priority order** (`001` -> `002` -> `003` -> `004` -> `005`):
   - Open `spec.md` to confirm functional requirements and acceptance scenarios.
   - Open `plan.md` for architecture, schema migrations, and file-level impact.
   - Check off atomic tasks (`T001`, `T002`, ...) in `tasks.md` as you implement and verify each unit.
4. **Adding a new feature**: Copy files from `templates/` into `specs/006-<feature-slug>/` and follow the `spec -> plan -> tasks -> implement` loop.
