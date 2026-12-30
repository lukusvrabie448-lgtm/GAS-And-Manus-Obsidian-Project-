# Obsidian Music Player

Obsidian is a dark, editorial listening archive for discovering, organizing, and playing music. The app includes a responsive player, library and playlist views, lyrics, room listening, themes, and optional catalog integrations.

## Requirements

- Node.js 22 or later
- npm
- Firebase project settings for authentication and Firestore features

## Run locally

```bash
npm install
cp .env.example .env
# Fill in the values required for your environment.
npm run dev
```

The development server starts the app and API through `server.ts`. Keep real credentials in `.env` or your deployment platform's secret store; never commit them.

## Environment configuration

See [`.env.example`](.env.example) for the supported variables. Firebase client settings are in `firebase-applet-config.json`; Firebase deployment/rules references are kept in `firebase-blueprint.json` and `firestore.rules`. Optional catalog integrations can be left unset when unused.

## Checks

```bash
npm run lint
npm run build
```

## Project notes

- [`requirements.md`](requirements.md) records the current product requirements.
- [`architecture.md`](architecture.md) describes the UI and implementation direction.
- `security_spec.md` documents security assumptions for the project.
