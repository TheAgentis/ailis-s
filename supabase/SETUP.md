# Private Library Sync

The client is implemented but disabled until a project is configured and you sign in. No reading data is uploaded before you press Sync now or enable Automatic sync.

1. Create a Supabase project on the Free plan. Do not enable paid add-ons.
2. Run `schema.sql` once in the project's SQL editor.
3. Enable email authentication. For a personal-only project, create your own user and disable new user signups.
4. In Authentication > Email templates, use `{{ .Token }}` in the Magic Link template to deliver an email code instead of a link. The app uses email OTP and does not read credentials from URLs.
5. In Library > Sync, enter the project URL and the publishable key starting with `sb_publishable_`. Never use a secret or service-role key. Configure, send a code, and sign in.
6. Press Sync now to merge this device's library with your private cloud row. Enable Automatic sync only if you want uploads after edits and checks every minute while signed in. Sign in again after a reload; sessions are intentionally kept in memory only.

## Behavior

The pinned official Supabase client keeps session tokens in memory. Synced data includes saved titles, reading history, chapter completion, chapter positions, reading statuses, collections, preferred releases, and confirmed source links. Image downloads, proxy settings and cached feeds stay local. Public project configuration is stored locally, not in GitHub.

Revision-checked writes retry conflicts. Per-record timestamps resolve edits; deletions use tombstones so removed titles do not reappear when another device syncs. Device clocks should be reasonably accurate. Local edits made during a request are merged and retried. The cloud payload is limited to 1 MB. Export remains available as an independent backup.

Sign out stops automatic uploads. Delete cloud copy removes the database row and disables automatic sync on this device; local data stays. Sign out on other devices first to prevent them re-uploading their copies. This does not delete your Supabase Auth account, which is managed in the dashboard.

## Verification Before Enabling

- Unauthenticated reads and writes are denied.
- User A cannot read, modify or delete User B's row.
- Two simultaneous updates cannot silently overwrite each other.
- Signing out stops uploads and clears in-memory credentials.
- Offline edits survive sign-in and conflict retries.
- Downloaded pages never leave the device.

The project-owner must verify these policies with two test users before relying on cloud privacy. Local merge/capture tests do not substitute for live RLS tests. Free-plan limits and inactivity pausing can change. Check https://supabase.com/pricing before provisioning.
