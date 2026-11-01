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

The root package forwards commands to the separate client package. For frontend
details, see [the client README](client/README.md).
