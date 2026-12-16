# Copilot instructions: fcp-sfd-bank-details

## What this is

Backend service for the Single Front Door (SFD) on Defra's Future Farming and Countryside Programme. It is a Hapi.js JSON API on Defra CDP with no UI, called service-to-service (primarily by `fcp-sfd-frontend`).

**Direction of travel:** this service is replacing the orchestration layer of the legacy "Bank Details Online" (ICE) service. It will integrate with **Dynamics 365 Finance (DAX)** and **Dynamics CRM (Dataverse)**, which remain the systems of record. This service does not store bank details itself. Expect it to:

- read supplier bank account information for a business from D365
- accept bank detail change requests, validate them, and write them to D365
- raise a case in CRM for caseworker review where required
- keep a like-for-like read API for legacy callers (e.g. the RPS portal) until they are retired

The repo started as the CDP Node.js backend template. Anything that looks like a stub or template leftover (hard-coded data, stub routes) is temporary: **replace it rather than build on it**. The code is changing quickly, so check the current source in `src/` rather than assuming this file lists every route or module. Background is in [docs/bank_details_service_replacement_overview.md](../docs/bank_details_service_replacement_overview.md).

## Stack

- Node **>= 24**, ESM (`"type": "module"`): use `import`/`export` and always include `.js` extensions.
- Hapi 21, convict (config), Joi (validation), `@hapi/boom` (errors).
- Logging via `hapi-pino` (ECS JSON in production, `pino-pretty` locally); metrics, tracing and secure context via `@defra/*` CDP plugins.
- Tests: Vitest. Lint and code style: neostandard (ESLint).
- Outbound HTTP uses the CDP forward proxy via environment variables; do not add manual proxy agents or custom `undici` dispatchers (that bypasses the proxy and the request never leaves the network).
- Local AWS emulation: floci (via compose).

## Commands

- `npm install`: install dependencies
- `npm run start:watch`: run on the host with nodemon on port 3010 (reads `.env`)
- `npm run docker:dev` / `npm run docker:debug`: run in Docker Compose with local AWS emulation (floci); debugger on localhost port 9233
- `npm run docker:test`: run lint and tests in a container
- `npm test` / `npm run test:watch`: Vitest with coverage / watch (`npm test` runs `lint` first)
- `npm run lint` / `npm run lint:fix`: check / fix lint and code style
- `npm run setup:husky`: enable the pre-commit hook (synthetic ID check, detect-secrets, `lint:fix`)
- Before pushing, run `npm run security-audit` and `npm test`. CI (`.github/workflows/check-pull-request.yml`) runs both (tests via `npm run docker:test`) plus the synthetic ID check, a `detect-secrets` scan of every tracked file, a Docker image build, SonarCloud and a dependency review that fails on high severity.
- Pin GitHub Actions to a full commit SHA with the version in a trailing comment (`uses: owner/action@<sha> # v1.2.3`)

## Architecture

Keep dependencies flowing inward:

`routes → services → clients (D365, CRM, AWS, other upstreams)`

- `src/index.js` starts the server. `src/api/index.js` builds the Hapi server and registers plugins; `src/api/router.js` registers the routes.
- `src/api/v1/` holds versioned routes with thin handlers: validate input, call a service, shape the response. Build route paths from `config.get('baseUrl.v1')` (default `/api/v1`). Keep `/health` at the root for CDP platform health checks. Mirror versioned routes under `test/unit/api/v1/` and `test/integration/narrow/api/v1/`.
- `src/api/common/helpers/` holds server helpers (start-server, fail-action, pulse, request logging and tracing). `src/plugins/` holds custom Hapi plugins such as `jwt-auth.js`, `local-auth.js` and `mongodb.js`.
- `src/data/db.js` owns the MongoDB connection: the `mongodb` plugin connects at startup (with `server.secureContext`) and closes it on server stop. After connecting, the plugin creates each collection's indexes: define them in `src/data/indexes/<collection>.js` with the shared `createIndex` helper (`src/data/create-index.js`), which stops startup if an index can't be created. Get the database with `getDb()` from data-access modules, never from handlers. Never store bank details in MongoDB.
- `src/config/index.js` is the single source of config (convict, strict), built from per-area files (`server.js`, `auth.js`, `database.js`, `logging.js`, `proxy.js`, `tracing.js`). Never read `process.env` elsewhere.
- Business logic belongs in `src/services/`; calls to D365, CRM or other upstreams belong in dedicated client modules with timeouts, retries and token handling. Never call upstreams from handlers.
- Keep D365/CRM response shapes at the client boundary. Map them to domain objects before they reach routes, so upstream changes don't leak into the API contract.
- Long-running or asynchronous work (such as change requests and case creation) should be decoupled via queues rather than done inline in a request.
- Logging lives in `src/logging/` (`logger.js`, `logger-options.js`). Shared utilities, including `build-*-log.js` log builders, live in `src/utils/`. Add `src/constants/` and `src/errors/` when the first file needs them.

## Conventions

- No semicolons, 2-space indent, single quotes (enforced by neostandard). Run `npm run lint:fix` before committing.
- Don't extend or modify the neostandard ruleset (FCP standard): no `rules` overrides, `noStyle`, `noJsx` or `eslint-disable` comments. Fix the code instead.
- Validate all params, query and payload with Joi. Return errors with Boom, and never leak stack traces or upstream error bodies.
- Authenticate callers on every non-health route. `createServer()` selects `src/plugins/jwt-auth.js` for JWT verification or `src/plugins/local-auth.js` for the local bypass. Both register the `jwt` strategy as the server default, so routes are protected unless they opt out; `/health` is the only route that sets `auth: false`.
- Auth verifies AWS WebIdentity JWTs with `jose` against the remote JWKS, checking issuer, audience, RS256 and a subject role built from `AWS_ACCOUNT` and `BANK_DETAILS_ALLOWED_CALLER`, so only `fcp-sfd-frontend` can call protected routes. A rejected token is a 401; an unreachable JWKS is a 503, so an outage isn't reported as an auth failure.
- `JWT_AUTH_BYPASS=true` skips verification and is for local development only: `createServer()` rejects it when `ENVIRONMENT` is not `local`, and `local-auth.js` independently rejects registration outside `local`. The `start:watch` and `start:debug` scripts, Docker Compose and `vitest.config.js` all enable it. With the bypass on, requests are authenticated as `BANK_DETAILS_ALLOWED_CALLER` with credentials in the same shape as the real path (`token`, `sub`, `serviceName`; `sub` uses the fake account `000000000000`), and a warning is logged at startup.
- Log with the shared logger, never `console`. **Never log bank details (account name, number, sort code) or other PII**, and don't log full upstream payloads. The `log.redact` paths in `src/config/logging.js` are a backstop, not a reason to log sensitive values.
- No real data, secrets or credentials in code, tests or fixtures; use obviously fake values.
- Use named constants rather than magic values; no commented-out code; JSDoc on exported functions.
- New config needs `doc`, `format`, `default` and `env` in the matching `src/config/*.js` file (add a new area file and spread it into `src/config/index.js` if none fits). Collection names (`mongo.collections.*`) are the exception: they're the same in every environment, so give them `doc`, `format` and `default` only, as `fcp-sfd-object-processor` does.
- Pin exact dependency versions and check `npm audit`. Don't introduce alternative frameworks (Express, Jest, dotenv).

## Testing

- Unit tests live in `test/unit/` and narrow integration tests in `test/integration/narrow/`; both mirror `src/`. Name tests by behaviour (`should return 404 when no bank details exist for the SBI`).
- Unit-test route handlers, and test routes end to end in `test/integration/narrow/` through `createServer()` and `server.inject()`; stop the server in teardown.
- Vitest globals are off: import `describe`, `test`, `expect` and `vi` from `vitest`.
- Cover the happy path, validation failure, auth failure and upstream failure (timeouts, 4xx/5xx) for every route.
- Mock outbound calls (`fetchMock` is set up in `test/setup.js`); never hit real D365 or CRM in tests.
- `createServer()` connects to MongoDB, so narrow tests need a real one: `npm run docker:test` starts its own, and host runs use the shared local container on port 27017. Tests use the `fcp-sfd-bank-details-test` database via `test/helpers/mongo.js`; mock `src/data/db.js` in unit tests.
- `vitest.config.js` sets `JWT_AUTH_BYPASS=true`, so `createServer()` selects the local auth plugin. Test rejected-caller behaviour against the real strategy rather than assuming the bypass.
- Coverage must stay **at or above 90%** (SonarCloud quality gate).

## Skills

`.github/skills/` holds the detailed working rules for this repo. Follow them rather than restating them here:

- `standards` — how to read, write and refactor code here, and the quality gates to clear before finishing a task.
- `testing` — test framework, layout, naming and mocking rules. Load it whenever the work touches tests.
- `code-review` — the Defra standards checklist to apply when reviewing a change.
- `create-pr` and `create-jira-ticket` — the branch, PR and FLS2 ticket workflows.

Where a skill overlaps with this file, the skill is the more detailed source. `README.md` is the human-facing guide to running and configuring the service.
