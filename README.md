# Miru

Run the frontend commands from this repository's root directory:

```sh
npm run client:install
npm run client:dev
```

| Command | Purpose |
| --- | --- |
| `npm run client:install` | Install client dependencies. |
| `npm run client:dev` | Start the client development server. |
| `npm run client:build` | Check TypeScript and build the client for production. |
| `npm run client:preview` | Preview the production build after building it. |
| `npm run client:scripts` | List the available client scripts. |
| `npm run client:test` | Run unit tests once. |
| `npm run client:test:watch` | Watch for unit test changes. |
| `npm run client:test:e2e:install` | Install Chromium, Firefox, and WebKit for browser tests. |
| `npm run client:test:e2e` | Build the client and run browser smoke tests in all three engines. |
| `npm run client:check` | Run unit tests, the production build, and browser tests. |

The root package forwards commands to the separate client package. For frontend
details, see [the client README](client/README.md).

## Testing and CI

After installing client dependencies, install the test browsers once and run all checks:

```sh
npm run client:test:e2e:install
npm run client:check
```

Vitest is configured for future unit tests. There are currently no unit tests:
an empty suite is explicitly allowed and does not demonstrate unit test coverage.
Remove `passWithNoTests` from the Vitest configuration when adding the first
meaningful unit test. Browser tests already check that Miru loads successfully
without application errors in Chromium, Firefox, and WebKit.

GitHub Actions runs these checks on pull requests to `main`, pushes to `main`,
and manual runs. It uses Node 24 on Ubuntu 24.04. Browser reports and failure
artifacts are kept for seven days; test artifacts are ignored by Git.

The workflow must run on GitHub after it is pushed before hosted CI can be
considered verified. This setup does not change branch protection or deploy the app.
