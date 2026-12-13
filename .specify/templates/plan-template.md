# Technical Implementation Plan: <Feature Name>

- **Feature ID**: `<NNN-feature-slug>`
- **Spec Reference**: `./spec.md`

---

## 1. Constitution Check
Evaluate compliance against `.specify/memory/constitution.md`:
- [ ] **Article I (Stack & Config)**: Uses Prisma singleton, no hardcoded localhost/secrets, no Mongoose.
- [ ] **Article II (Security & RBAC)**: Explicit auth/role/ownership guards, validators before I/O, rate limits.
- [ ] **Article III (Commerce Integrity)**: Transactional stock/orders, live pricing, immutable order history.
- [ ] **Article IV (API Standards)**: Safe GETs, clamped pagination, proper 4xx/5xx codes.
- [ ] **Article V (Design & UX)**: Light Editorial tokens, `imageUrl` pipe, responsive, accessible.
- [ ] **Article VI (Quality & Tests)**: Automated tests planned, no dead dependencies introduced.

## 2. Architecture & Design Decisions
Key design choices, trade-offs, and component interactions.

## 3. Data Model Changes (`prisma/schema.prisma`)
- New models / enums / fields / indexes / migration notes.

## 4. API Contract Changes (`web api/`)
- Endpoints added or modified, request/response schemas, status codes, middleware chain.

## 5. Frontend Changes (`frontend/`)
- Routes, guards, services, models, components, styles.

## 6. Verification & Rollout Plan
- Unit/integration tests, Playwright E2E scenarios, migration safety, rollback strategy.
