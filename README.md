# Idle Gambit

A chess incremental game: learn how the pieces move, hire students to automate what you've mastered, and climb from Novice to World Champion.

Erstellt mit der [Software Factory](https://github.com/KCMKiwa/software-factory).

## Loslegen

```bash
npm install
npm run dev
```

Dann <http://localhost:3000> öffnen.

## Befehle

| Befehl              | Was es macht                                   |
| ------------------- | ---------------------------------------------- |
| `npm run dev`       | Entwicklungsserver starten                     |
| `npm run lint`      | ESLint ausführen                               |
| `npm run typecheck` | TypeScript prüfen                              |
| `npm test`          | Tests mit Vitest ausführen                     |
| `npm run build`     | Produktions-Build erstellen                    |
| `npm run check`     | Alles oben nacheinander (wie die CI-Pipeline) |

## Pipeline

- **CI** (`.github/workflows/ci.yml`): läuft bei jedem Push und Pull Request. Lint, Typecheck, Tests und Build.
- **Deploy** (`.github/workflows/deploy.yml`): deployt auf Vercel (Production), aber nur wenn `main` in den Branch `production` gepusht wird:

  ```bash
  git push origin main:production
  ```

  Alternativ in GitHub unter *Actions → Deploy to Vercel → Run workflow*.

Die Ergebnisse beider Workflows stehen zusätzlich als JSON im Branch `factory-status`.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS, ESLint, Vitest + Testing Library, Dependabot.
