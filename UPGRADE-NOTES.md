# Reader Reliability and Library Upgrade

## Acceptance Checks

- Search returns exact titles first, displays partial source results, and ignores superseded queries.
- Search supports source, original-language, publication-status and genre filters. Unknown metadata is not guessed; a genre filter excludes titles without genre data.
- Fuse.js 7.1.0 provides typo suggestions from fetched titles and the local library/history. It is not an index of every title on every source.
- Chapter identity preserves volumes, decimals, languages, specials and oneshots. Ambiguous source editions remain separate unless the user confirms a link.
- Reading checkpoints use title-scoped chapter identity. Legacy raw-ID checkpoints are still read. Image fallback maps the old page proportionally to the new release's page count.
- Update checks store canonical chapter keys so alternate releases do not inflate new-chapter counts. An unmatched historical checkpoint is reported as unknown rather than zero unread.
- Library offers Continue reading, per-title collections, collection filtering and backup support for collections.
- Downloads run sequentially in a queue, retry transient requests, enforce a configurable 25-2000 MB cap (300 MB default), expose failed-job retry, and remove incomplete caches. Pending jobs do not survive a page reload; completed downloads do.
- App updates are explicitly applied with an Update available button so reading is not interrupted. Offline assets include every local runtime script.
- Sync is optional and requires a user-owned Supabase project. See `supabase/SETUP.md`. Unit tests cover merging and change capture; live account separation must still be tested in the configured project.

## External Limitation

The deployed proxy receives HTTP 403 and `Bot challenge not passed` from MangaDex. The app does not bypass that challenge. It tries the ordinary direct API route and then the configured proxy, reports failure, and keeps other providers available. MangaKatana and MangaPill were verified through search, chapter lists and first images by the live smoke script.

## Verification

Run `node --test tests/*.test.cjs` for deterministic tests. Run `node tests/source-smoke.cjs` for external source checks. External checks may fail while unit tests pass; this is a source-availability signal, not grounds for deleting or weakening the checks.
