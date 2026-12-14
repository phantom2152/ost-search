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

## API

- `GET /api/v1/titles?query=...` searches movies and shows by name. Optional filters: `type`, `year`, `query_match`, and `full_search`.
- `GET /api/v1/subtitles` accepts `query`, `moviehash`, `title_id` (a movie or episode), `parent_title_id` (a show), `imdb_id`, or `tmdb_id`. Optional filters include `languages`, `season`, `episode`, and `page`; show episodes can use `parent_imdb_id` or `parent_tmdb_id` with season and episode.
- `POST /api/v1/subtitles/{fileId}/download` streams one subtitle file. Quota is returned in `X-Quota-Remaining` and `X-Quota-Reset`.

Each subtitle result includes every file with its `downloadFileId` (the OpenSubtitles `file_id`, distinct from the subtitle's `id`).
Search results also include release, language, download count, hash-match, trusted, hearing-impaired, AI-translated, and machine-translated fields.

All `/api/v1` endpoints accept the session cookie or `Authorization: Bearer <password>`.
