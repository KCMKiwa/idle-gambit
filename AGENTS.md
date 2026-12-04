<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Software Factory

- Vor jedem Push `npm run check` ausführen; alles muss grün sein.
- Workflows unter `.github/workflows/` nur bewusst ändern: `deploy.yml` deployt ausschliesslich beim Push auf den Branch `production`.
- Projektname und Beschreibung stehen zentral in `src/lib/site.ts`.
- Keine Google Fonts über `next/font/google` (Build braucht dann Netz); Systemschriften oder `next/font/local` verwenden.
