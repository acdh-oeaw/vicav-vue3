# VICAV frontend

VICAV (Vienna Corpus of Arabic Varieties) is a Vue 3/Nuxt 4 single-page application. A single
codebase serves four distinct app instances — **VICAV**, **SHAWI**, **TUNOCENT**, and **Wibarab** —
selected at runtime by the backend URL. Content is presented in MDI windows (WinBox) whose state is
serialized in the URL.

This README file is AI generated and maintained using AI.

## Tech stack

| Category      | Technology                                                                        |
| ------------- | --------------------------------------------------------------------------------- |
| Framework     | Nuxt 4, Vue 3                                                                     |
| Language      | TypeScript                                                                        |
| Styling       | Tailwind CSS 4                                                                    |
| State         | Pinia, TanStack Query                                                             |
| UI            | WinBox (window management), MapLibre GL / Leaflet (maps), CodeMirror (search bar) |
| Testing       | Playwright (E2E), Vitest (unit)                                                   |
| Observability | OpenTelemetry                                                                     |
| Validation    | Zod (runtime validation from OpenAPI spec)                                        |

## Prerequisites

- [Node.js 24.x](https://nodejs.org/en/download)
- [pnpm 11.x](https://pnpm.io/installation) (enabled via corepack: `corepack enable`; the repo pins
  `pnpm@11.1.2` via `packageManager`)

## Getting started

```bash
# Copy the example environment file and configure your local variables
cp .env.example .env.local

# Install dependencies. This runs `nuxt prepare` and generates the API client
pnpm install

# The install process also:
#   1. Downloads openapi.json from acdh-oeaw/vicav-app-api@master
#   2. Generates the TypeScript API client in app/lib/api-client/ via swagger-typescript-api (gitignored)
#   3. Bundles app/assets/openapi.json for runtime schema validation (gitignored)

# Start the development server
pnpm run dev
```

Open http://127.0.0.1:3000 in your browser.

## Environment variables

Copy `.env.example` to `.env.local` and adjust as needed.

| Variable                      | Description                                                                                                                                                                                  |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NUXT_PUBLIC_API_BASE_URL`    | **Required.** Base URL of the backend API. Determines which app (VICAV, SHAWI, TUNOCENT, Wibarab) is displayed.                                                                              |
| `NUXT_PUBLIC_APP_BASE_URL`    | Public URL of this frontend (default: `http://localhost:3000`).                                                                                                                              |
| `NUXT_PUBLIC_REDMINE_ID`      | Redmine project ID for the imprint service.                                                                                                                                                  |
| `NUXT_PUBLIC_MATOMO_BASE_URL` | Matomo analytics base URL (analytics is only active when `NUXT_PUBLIC_MATOMO_ID` is also set; `.env.example` ships the ACDH instance).                                                       |
| `NUXT_PUBLIC_MATOMO_ID`       | Matomo site ID (optional).                                                                                                                                                                   |
| `NUXT_PUBLIC_API_USER`        | API username for authenticated endpoints (optional).                                                                                                                                         |
| `NUXT_PUBLIC_API_PASS`        | API password for authenticated endpoints (optional).                                                                                                                                         |
| `NUXT_PUBLIC_CURRENT_GIT_SHA` | Set automatically by `pnpm run dev` / `pnpm build` via `git describe`; used as the OpenTelemetry service version.                                                                            |
| `NUXT_API_BASE_URL`           | Server-only backend URL for server-side requests (falls back to `NUXT_PUBLIC_API_BASE_URL`; set for internal K8s communication). Only applied on the server and only when not running in CI. |
| `BOTS`                        | Set to `enabled` to allow web crawlers; defaults to `disabled`.                                                                                                                              |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | OpenTelemetry collector endpoint (e.g., `http://127.0.0.1:4317`).                                                                                                                            |

### Backend URLs

Set `NUXT_PUBLIC_API_BASE_URL` to one of the following to switch apps:

| App      | Backend URL                                                                          |
| -------- | ------------------------------------------------------------------------------------ |
| VICAV    | `https://vicav-dev.acdh.oeaw.ac.at` or `https://vicav.acdh.oeaw.ac.at`               |
| SHAWI    | `https://shawi-api.acdh-dev.oeaw.ac.at` or `https://shawi-api.acdh.oeaw.ac.at`       |
| TUNOCENT | `https://tunocent-api.acdh-dev.oeaw.ac.at` or `https://tunocent-api.acdh.oeaw.ac.at` |
| Wibarab  | `https://wibarab-api.acdh-dev.oeaw.ac.at` or `https://wibarab-api.acdh.oeaw.ac.at`   |

A locally running VICAV backend can be used via `http://localhost:8984`.

The app itself accepts any backend URL. The exact-match restriction applies to Playwright only:
`playwright.config.ts` maps `NUXT_PUBLIC_API_BASE_URL` to a backend name against the list above and
throws `Unknown backend <url>` for anything else (no trailing slashes allowed).

## Scripts

| Command                                         | Description                                                                                                                |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run dev`                                  | Start the development server (http://127.0.0.1:3000).                                                                      |
| `pnpm build`                                    | Build the production server (also regenerates the API client).                                                             |
| `pnpm run start`                                | Start the production server (requires a prior build).                                                                      |
| `pnpm run start:local`                          | Start production server with `.env.local` loaded.                                                                          |
| `pnpm run start:preview`                        | Preview the built app locally.                                                                                             |
| `pnpm run test`                                 | Run the full check suite: env dump, Playwright browser install, format, lint, typecheck, unit, E2E. Requires `.env.local`. |
| `pnpm run test:unit`                            | Run Vitest unit tests.                                                                                                     |
| `pnpm run test:e2e`                             | Run Playwright E2E tests (requires a built app).                                                                           |
| `pnpm run test:e2e:ui`                          | Run Playwright E2E tests with interactive UI.                                                                              |
| `pnpm run test:e2e:debug`                       | Run Playwright E2E tests in debug mode.                                                                                    |
| `pnpm run test:e2e:codegen`                     | Record a new Playwright test via codegen.                                                                                  |
| `pnpm run generate:api-client`                  | Download `openapi.json` and regenerate the TypeScript API client.                                                          |
| `pnpm run validate`                             | Run format check, lint, typecheck, and unit tests.                                                                         |
| `pnpm run analyze`                              | Nuxt bundle analysis.                                                                                                      |
| `pnpm run format:check` / `pnpm run format:fix` | Check / fix code formatting.                                                                                               |
| `pnpm run lint:check` / `pnpm run lint:fix`     | Check / fix lint errors.                                                                                                   |
| `pnpm run types:check`                          | Run Nuxt type checking.                                                                                                    |

## Testing

### Unit tests

Vitest runs unit tests co-located with source files (`*.test.ts`, `*.nuxt.spec.ts`).

```bash
pnpm run test:unit
```

### E2E tests

Playwright E2E tests live in `e2e/pages/{vicav,shawi,tunocent,wibarab}/`. Tests run against real
backends; the backend is selected via `NUXT_PUBLIC_API_BASE_URL` in your `.env.local`.

**Important:** E2E tests require a pre-built application, because Playwright starts the built server
(`pnpm run start:local`) via `webServer`. The `NUXT_PUBLIC_*` variables are **not** baked into the
bundle: Nuxt re-reads them from the environment every time the server starts, so switching backends
does **not** require a rebuild. Kill any process already listening on port 3000 first — Playwright
reuses it (`reuseExistingServer`) instead of restarting it with the new backend.

```bash
# Build the app once
pnpm build

# Run E2E tests (backend is taken from .env.local)
pnpm run test:e2e
```

See [docs/tests.md](./docs/tests.md) for detailed information on backend switching and test
organization.

## Project structure

```
vicav-vue3/
├── app/                       # Nuxt application source
│   ├── assets/                # Static assets (OpenAPI spec, map styles)
│   ├── components/            # Vue components
│   ├── composables/           # Vue composables (business logic)
│   ├── config/                # App configuration (i18n, imprint, data types)
│   ├── layouts/               # Page layouts
│   ├── lib/                   # Generated API client (gitignored) + hand-written project code
│   │   ├── api-client/        # Generated API client (gitignored)
│   │   └── project/           # Backend project response preparation/validation
│   ├── pages/                 # Route pages
│   ├── plugins/               # Nuxt plugins (query client, store init)
│   ├── stores/                # Pinia stores
│   ├── styles/                # Global CSS / Tailwind
│   ├── types/                 # TypeScript type definitions
│   └── utils/                 # Utility functions
├── server/                    # Server-side Nitro routes & plugins
│   ├── api/                   # API endpoints (NoSketch proxy, export)
│   ├── instrumentation.ts     # OpenTelemetry preset (nitro `otel.preset`)
│   ├── plugins/               # Server plugins
│   └── routes/                # Custom routes (status)
├── shared/                    # Shared utilities (API client wrapper)
│   └── utils/
├── e2e/                       # Playwright E2E tests
│   ├── pages/                 # Test specs per app
│   └── seed.spec.ts           # Codegen placeholder (never matches `testMatch`)
├── docs/                      # Architecture documentation
├── specs/                     # Test plans
├── public/                    # Public assets (favicon, robots.txt, css)
├── patches/                   # pnpm patches (winbox, liqe, @types/winbox)
├── .devcontainer/             # Devcontainer configuration
├── .github/                   # GitHub Actions workflows
├── checkenv.mjs               # Dumps the environment (run by `pnpm run test`)
├── heroku-postbuild-cleanup.js # CI image cleanup (run by `heroku-postbuild`)
├── pnpm-workspace.yaml        # pnpm overrides, build allowlist, patched dependencies
├── playwright.config.ts       # Playwright configuration
├── vitest.config.ts           # Vitest configuration
└── nuxt.config.ts             # Nuxt configuration
```

## Architecture highlights

- **Window-driven MDI**: All content opens in WinBox windows. Window state is serialized in the URL,
  enabling deep linking.
- **Composable-first**: Business logic resides in `app/composables/use-*.ts`. Components are thin
  dispatchers.
- **TanStack Query**: All API calls use TanStack Query with a 15‑minute stale time. During SSR the
  dehydrated state timestamps are bucketed to 3‑minute windows so that compressed SSR responses stay
  cacheable.
- **Client-only components**: Maps and the window manager are client‑only (`.client.vue` suffix).
- **Zod schemas**: Window types are defined in `app/types/global.ts` as discriminated unions.
- **API contract**: The backend API contract lives in the
  [`vicav-app-api`](https://github.com/acdh-oeaw/vicav-app-api) repository. On install,
  `openapi.json` is downloaded and the TypeScript client is generated with `swagger-typescript-api`.
  The same OpenAPI document is converted to Zod schemas (`useOpenapiSchema()` +
  `z.fromJSONSchema()`) to validate backend responses at runtime (e.g., TEI metadata, dictionary
  entries), keeping runtime validation in lockstep with the contract.

### Documentation

| File                                                                           | Purpose                                                               |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| [docs/windowTypes.md](./docs/windowTypes.md)                                   | Reference for all window `targetType` values and their params schemas |
| [docs/menu.md](./docs/menu.md)                                                 | Menu system overview: components, data flow, menu item types          |
| [docs/searchbar.md](./docs/searchbar.md)                                       | Searchbar component: tag/text modes, CodeMirror, Lucene/CQL syntax    |
| [docs/tei-metadata-loading-caching.md](./docs/tei-metadata-loading-caching.md) | TEI metadata loading pipeline: 3‑layer caching, parsing, joins        |
| [docs/dict-entry-component-mapping.md](./docs/dict-entry-component-mapping.md) | Dictionary entry rendering: API field to template mapping             |
| [docs/tests.md](./docs/tests.md)                                               | E2E testing guide: backend switching, test locations, selectors       |
| [specs/menu-test-plan.md](./specs/menu-test-plan.md)                           | Comprehensive menu test plan                                          |
| [specs/tunocent-menu-test-plan.md](./specs/tunocent-menu-test-plan.md)         | TUNOCENT app test plan                                                |
| [specs/shawi-menu-test-plan.md](./specs/shawi-menu-test-plan.md)               | SHAWI app test plan                                                   |

## CI/CD

The project uses GitHub Actions (`.github/workflows/starter.yaml`), triggered on every push to any
branch and via `workflow_dispatch`. The workflow itself only prepares environments and delegates the
actual work to reusable workflows from `acdh-oeaw/gl-autodevops-minimal-port`:

1. **Build**: Creates a Herokuish image containing the built Nuxt app.
2. **Test**: Runs Vitest and Playwright E2E tests against each backend variant.
3. **Deploy**: Deploys to a Kubernetes cluster.

### Environments

| Branch / Trigger         | Environment       |
| ------------------------ | ----------------- |
| `main` or a `vX.Y.Z` tag | `production`      |
| `develop`                | `review/develop`  |
| Any other branch         | `review/<branch>` |

Only tags of the exact form `v<major>.<minor>.<patch>` (e.g. `v0.9.5`) trigger the `production`
environment; other tags fall through to `review/<tag>`.

Each app variant (SHAWI, TUNOCENT, Wibarab) additionally gets a suffixed environment per branch
(`-shawi`, `-tunocent`, `-wibarab`) with separate backend configurations.

### GitHub variables & secrets

Configure in the repository settings (per environment):

- **Variables**: `NUXT_PUBLIC_API_BASE_URL`, `NUXT_PUBLIC_APP_BASE_URL`, etc., plus
  `KUBE_INGRESS_BASE_DOMAIN` (used to derive the deployment URL) and `PUBLIC_URL` (optional; if set,
  it overrides the URL derived from `KUBE_INGRESS_BASE_DOMAIN`).
- **Variables** (copied between environments): `SERVICE_ID_*` and `K8S_SECRET_*` are copied from the
  template environment (`develop`) into new review environments by the workflow.
- **Secrets**: `ENVIRONMENT_WRITE_TOKEN` (fine-grained PAT used to copy template variables into new
  review environments) and the Kubernetes credentials consumed by the reusable workflows.

### Testing CI deployment locally

The automated build process is roughly equivalent to:

```bash
# Set CI=true to trigger production-like cleanup
# $env:CI='true'  # Windows
export CI=true  # macOS / Linux
pnpm build
pnpm run test
pnpm prune --prod
pnpm run start
```

If you did not set environment variables but keep them in `.env.local`, use:

```bash
pnpm run start:local
```

This loads `.env.local` as environment and then executes `pnpm run start`.

Open the production server on http://localhost:3000 and verify the app loads correctly.

**Note:** If you do not verify that these commands work after major overhauls, there is a high
chance that `pnpm run dev` works but the deployed container does not.

Restore dev packages afterwards:

```bash
# Unset CI
# $env:CI=''  (Windows)
# unset CI  (macOS / Linux)
pnpm prune
```

## Release

1. Checkout the `main` branch.
2. Merge `develop` into `main`.
3. Create an annotated tag for the new version: `git tag -a v0.9.0 -m "Release v0.9.0"`.
4. Push the commit and tag: `git push && git push origin --tags`.
5. Checkout the `develop` branch.
6. Merge `main` into `develop`.
7. Push the `develop` branch.

The git tag is the authoritative version: the `version` field in `package.json` is kept in sync
manually (sometimes, can read `0.8.0` while the latest tag is `v0.9.5`). The tag must have the exact
form `v<major>.<minor>.<patch>` — only such tags trigger the `production` environment in CI.

## Telemetry

This project is instrumented with OpenTelemetry to collect traces and metrics. Configure the
exporter endpoint via the `OTEL_EXPORTER_OTLP_ENDPOINT` environment variable in `.env.local`. See
`.env.example` for reference.

For a local setup, use the Jaeger all‑in‑one Docker image:

```bash
docker run --rm --name jaeger \
   -e COLLECTOR_ZIPKIN_HOST_PORT=:9411 \
   -p 16686:16686 \
   -p 4317:4317 \
   -p 4318:4318 \
   -p 14250:14250 \
   -p 14268:14268 \
   -p 14269:14269 \
   -p 9411:9411 \
   jaegertracing/all-in-one:latest
```

Then set `OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4317` in your `.env.local` file.

## Maps

The global map configuration has been moved from environment variables to
`app/assets/mapStyles.json`.

## Development container

A `.devcontainer` configuration is provided for VS Code Remote - Containers. It uses the
`gplane/pnpm:10-node24` image, forwards port 3000, and pre‑configures the Wibarab backend for
development. Note that the image ships pnpm 10 while the repo requires pnpm 11 — run
`corepack enable && corepack prepare pnpm@11.1.2 --activate` inside the container if the install
fails.

## Instances

The deployment workflow configures the following targets:

| Instance            | Branch    | Target URL                             |
| ------------------- | --------- | -------------------------------------- |
| VICAV production    | `main`    | https://vicav.acdh-dev.oeaw.ac.at/     |
| Shawi production    | `main`    | https://shawi.acdh.oeaw.ac.at          |
| Tunocent production | `main`    | https://tunocent.acdh.oeaw.ac.at/      |
| WIBARAB production  | `main`    | https://wibarab.acdh-dev.oeaw.ac.at    |
| VICAV develop       | `develop` | https://vicav-vue.acdh-dev.oeaw.ac.at/ |
| Shawi develop       | `develop` | https://shawi.acdh-dev.oeaw.ac.at/     |
| Tunocent develop    | `develop` | https://tunocent.acdh-dev.oeaw.ac.at   |
| WIBARAB develop     | `develop` | https://wibarab.acdh-dev.oeaw.ac.at/   |

Other branches use review environments. Unless an environment overrides `PUBLIC_URL`, the workflow
generates these target URLs using a normalized branch name:

| Instance        | Generated target URL                                      |
| --------------- | --------------------------------------------------------- |
| VICAV review    | `https://<branch>.acdh-cluster-2.arz.oeaw.ac.at`          |
| Shawi review    | `https://shawi-<branch>.acdh-cluster-2.arz.oeaw.ac.at`    |
| Tunocent review | `https://tunocent-<branch>.acdh-cluster-2.arz.oeaw.ac.at` |
| WIBARAB review  | `https://wibarab-<branch>.acdh-cluster-2.arz.oeaw.ac.at`  |

Version tags matching `v<number>.<number>.<number>` also use the production environments. These are
configured targets; a deployment may not have succeeded or be reachable at each URL.

## License

MIT — see the `license` file for details.

## Maintenance Prompt

Use this prompt before releasing a new version:

```text
Check `readme.md` for accuracy and completeness.
```
