# Subtitle search

Search and download subtitles from OpenSubtitles.

Set these environment variables:

- `OPENSUBTITLES_API_KEY`
- `OPENSUBTITLES_APP_NAME`
- `APP_PASSWORD`
- `SESSION_SECRET`

Install dependencies and start the development server:

```bash
pnpm install
pnpm dev
```

Authenticate with a session cookie by sending your password to `POST /api/session`,
or send `Authorization: Bearer <password>` to protected `/api/v1` endpoints.
