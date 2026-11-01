# Miru client

Blank frontend foundation for Miru, built with Vite, TypeScript, and Tailwind CSS. The page starts empty with the browser tab title `Miru`.

## Development

From this directory, run:

```sh
npm install
npm run dev
```

## Production

```sh
npm run build
npm run preview
```

The build checks TypeScript and writes production assets to `dist/`.

Tailwind CSS is configured through `@tailwindcss/vite` in `vite.config.ts` and imported in `src/style.css`. Add future UI through `src/main.ts` and style it with Tailwind utility classes.
