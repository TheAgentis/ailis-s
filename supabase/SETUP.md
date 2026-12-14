# Private Library Sync Preparation

Sync is not enabled yet. No reading data is uploaded by this preparation.

1. Create a Supabase project on the Free plan. Do not enable paid add-ons.
2. Run `schema.sql` once in the project's SQL editor.
3. Enable email authentication. For a personal-only project, create your own user and disable new user signups.
4. Set the authentication Site URL and allowed redirect URL to the exact current GitHub Pages address. Update these after any repository rename.
5. The client integration will need the project URL and publishable key only. Never put a secret or service-role key in this repository or browser.

## Remaining Integration

Use the official Supabase client with session persistence disabled, keeping credentials in memory. Add explicit sign-in, sign-out, sync status, and account-data removal. Sync saved titles, reading history, positions, reading statuses and confirmed source links; exclude image downloads, proxy configuration and cached feeds.

Use revision-checked updates (`user_id` and expected `revision`) to prevent one device silently overwriting another. A conflict must re-read and merge before retrying. Reading history should select the newest timestamp per title; saved-title deletions need timestamped tombstones. Do not enable background uploads before this merge contract is tested.

## Verification Before Enabling

- Unauthenticated reads and writes are denied.
- User A cannot read, modify or delete User B's row.
- Two simultaneous updates cannot silently overwrite each other.
- Signing out stops uploads and clears in-memory credentials.
- Offline edits survive sign-in and conflict retries.
- Downloaded pages never leave the device.

Free-plan limits and inactivity pausing can change. Check https://supabase.com/pricing before provisioning. Database setup alone does not provide working cross-device sync.
