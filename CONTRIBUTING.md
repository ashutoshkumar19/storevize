# Contributing to StoreVize

Thank you for your interest in contributing to **StoreVize** — a free, open-source, self-hostable e-commerce platform. Contributions of all sizes are welcome: bug reports, features, themes, integrations, documentation, and tests.

Before you start, please read the [README](README.md) and the [Customer & Cloud Deployment Guide](docs/CUSTOMER_GUIDE.md).

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Ways to Contribute](#ways-to-contribute)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Development Workflow](#development-workflow)
- [Coding Standards](#coding-standards)
- [Testing](#testing)
- [Documentation](#documentation)
- [Reporting Issues](#reporting-issues)
- [Security](#security)
- [Pull Request Checklist](#pull-request-checklist)
- [License](#license)

## Code of Conduct

This project follows the spirit of the [Contributor Covenant](https://www.contributor-covenant.org/). Be respectful, constructive, and inclusive in all discussions. Harassment or discriminatory behaviour will not be tolerated and may result in removal from the project.

## Ways to Contribute

- **Bug reports** — reproducible defects in the API, storefront, admin panel, or connectors
- **Features** — new commerce capabilities, themes, or merchant-tooling improvements
- **Integrations** — new payment gateways, marketplaces, or logistics connectors
- **Documentation** — guides, comments, README and in-app docs improvements
- **Tests** — unit, integration, and NFR coverage for existing behaviour

## Getting Started

### Prerequisites

- **Node.js 20+** (LTS recommended) and **npm**
- **Docker + Docker Compose** (recommended for PostgreSQL 16, Redis 7, and Silo S3 storage)
- Git

### Setup

1. Fork the repository on GitHub, then clone your fork:

   ```bash
   git clone https://github.com/<your-username>/storevize.git
   cd storevize
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Configure environment variables:

   ```bash
   cp .env.example .env
   ```

   Generate a session secret and paste it into `.env`:

   ```bash
   openssl rand -hex 32   # SESSION_SECRET
   ```

   > For local development you may leave `DATABASE_URL` empty to use the local-disk persistence fallback. All gateway, connector, SMTP, and Vault credentials in `.env.example` are optional and server-side only.

4. Start the services. **Option A — full Docker stack** (PostgreSQL, Redis, Silo, backend, worker, frontend, Nginx):

   ```bash
   docker compose up -d --build
   curl http://localhost/api/v1/platform/health
   ```

   **Option B — local development** (NestJS API on `:3000`, storefront on `:3100`):

   ```bash
   npm run dev
   ```

   The background worker can be run separately with `npm run worker`.

## Project Structure

StoreVize is an enterprise TypeScript monorepo:

| Path | Contents |
| --- | --- |
| `backend/` | NestJS 12 API + worker — domain modules (`auth`, `catalog`, `commerce`, `operations`, `growth`, `connectors`, `storefront`, `platform`, `domains`), each split into Controllers, Services, and Repositories |
| `backend/src/core/` | Cross-cutting infrastructure: database/`BaseRepository`, cache, storage, security, mail, observability |
| `backend/database/migrations/` | PostgreSQL schema and RLS/index migrations |
| `frontend/` | React 19 + Vite 8 + Tailwind CSS 4 SPA — landing site, docs portal, onboarding wizard, merchant control panel, storefront engine, platform admin |
| `shared/` | Shared TypeScript domain logic: commerce engine, connector catalog, theme catalog, domain/DNS engine (consumed by both frontend and backend) |
| `docs/` | Customer guide, feature matrix, and the system architecture diagram (`architecture-light.svg` / `architecture-dark.svg`) |
| `scripts/` | Sandbox seeding and backup/restore utilities |

## Development Workflow

1. Create a feature branch from `main` with a descriptive name:
   - `feat/<short-description>`
   - `fix/<short-description>`
   - `docs/<short-description>`
   - `chore/<short-description>`
2. Make focused, single-purpose changes. Avoid mixing unrelated refactors into a feature PR.
3. Write [Conventional Commits](https://www.conventionalcommits.org/) style messages, for example:
   - `feat(commerce): add volume-tier pricing to checkout`
   - `fix(auth): scope refresh-token lookup to tenant`
   - `docs(readme): document Redis queue retries`
4. Open a pull request against `main`, describing **what** changed and **why**, linking any related issue (e.g. `Closes #12`), and include screenshots or recordings for UI changes.
5. Keep the PR up to date with `main` and respond to review feedback. A maintainer reviews every PR; please be patient — this is a volunteer-maintained project.

## Coding Standards

- **TypeScript everywhere.** Follow the existing style of the surrounding code; `npm run lint` (`tsc --noEmit`) must pass.
- **Backend:** place code in the correct domain module under `backend/src/modules/<domain>/`, keeping the Controller → Service → Repository separation. Reusable infrastructure belongs in `backend/src/core/`.
- **Shared logic first:** behaviour needed by both frontend and backend (engines, catalogs, types) goes in `shared/`, not duplicated.
- **Frontend:** use the existing patterns — pages in `frontend/src/pages/`, shared state with Zustand (`frontend/src/store/`), styling with Tailwind CSS utilities.
- **Multi-tenancy is sacred.** StoreVize isolates tenants with PostgreSQL Row-Level Security. Every query must remain tenant-scoped; never trust a client-supplied tenant/store identifier without verifying membership.
- **Idempotency:** money-moving and webhook-driven operations (payments, orders, connector syncs) must stay idempotent and safe to retry.
- **Secrets stay server-side.** Never commit `.env` files or real credentials, and never expose gateway/connector secrets to the client bundle. Add new variables to `.env.example` (empty, with a comment) instead.
- **Dependencies:** prefer the existing stack (NestJS, Express, `pg`, Zod, React, Zustand). Justify any new dependency in the PR description.
- **Accessibility & i18n awareness:** keep UI text semantic and avoid hard-coding currency assumptions — StoreVize supports INR + multi-currency and Indian GST.

## Testing

Run the checks before opening a PR:

```bash
npm run lint        # TypeScript typecheck (tsc --noEmit)
npm test            # Unit tests: commerce engine, connectors, domain/DNS, BaseRepository, Swagger/UI libs
npm run test:nfr    # NFR suite: auth/RBAC, concurrency, 100 themes, 22 connectors
npm run build       # Production frontend build
```

- Add or update tests for every behaviour change — especially in `shared/` engines and backend commerce/security paths.
- Bug fixes should include a regression test that fails without the fix.
- If you add a database change, add a migration under `backend/database/migrations/` and keep it tenant-safe (RLS policies + indexes where appropriate).

## Documentation

- Update `README.md`, `docs/CUSTOMER_GUIDE.md`, or the in-app docs content (`frontend/src/data/docs/`) whenever behaviour, configuration, or deployment changes.
- If you change the architecture, update **both** architecture diagrams (`docs/architecture-light.svg` and `docs/architecture-dark.svg`) and re-render the PNGs so light/dark rendering stays in sync.
- Keep docs practical: commands should be copy-pasteable and tested.

## Reporting Issues

Please search existing issues first to avoid duplicates. A good bug report includes:

- A clear, concise title (e.g. `fix: POS session total drifts after partial refund`)
- Steps to reproduce, expected vs. actual behaviour
- Your environment: OS, Node/Docker versions, deployment mode (all-in-one compose, split stacks, cloud)
- Relevant logs or screenshots — **with secrets, tokens, and customer data redacted**

For feature requests, describe the problem and the merchants/workflows it affects, not just the proposed solution.

## Security

Please do **not** open a public issue for security vulnerabilities (auth bypass, tenant-data exposure, payment flaws, secret leakage). Instead, contact the maintainer privately via GitHub: <a href="https://github.com/ashutoshkumar19" target="_blank" rel="noopener noreferrer">Ashutosh Kumar (@ashutoshkumar19)</a>. Include reproduction steps and impact; we will coordinate a fix and disclosure timeline with you.

## Pull Request Checklist

- [ ] Branch is based on the latest `main` and the PR is focused on a single change
- [ ] `npm run lint`, `npm test`, and `npm run test:nfr` pass
- [ ] New behaviour is covered by tests (including a regression test for fixes)
- [ ] Docs, `.env.example`, and architecture diagrams are updated where relevant
- [ ] No secrets, `.env` files, or customer data are committed
- [ ] Tenant isolation (RLS) and idempotency are preserved
- [ ] Commit messages follow Conventional Commits style

## License

By contributing, you agree that your contributions will be licensed under the **GNU General Public License v3.0 (GPL-3.0)** — the same license as the project. See [`LICENSE`](LICENSE) for the full terms.

Thank you for helping build open commerce infrastructure. Every contribution, large or small, is appreciated.
