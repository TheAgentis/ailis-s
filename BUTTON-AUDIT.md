# Button Audit - 2026.12.14.4

## Fixed

- Featured Start reading opens or resumes a chapter instead of duplicating Details. Featured controls are disabled until a title is available.
- Random uses the enabled catalog providers rather than requiring MangaDex.
- Refresh chapters invalidates both completed and in-flight caches for linked releases.
- Continue recognizes alternate releases; Next unread skips chapters already read.
- Browse filter changes supersede old requests. MangaKatana pagination no longer skips intermediate pages. Providers without filter metadata are excluded from unsupported filtered queries rather than returning unrelated results.
- Home sort selection no longer clears the Library's active tab state.
- Search filter controls retain their native keyboard behavior and are not recreated when another source responds.
- Fit height and two-page spreads stay within the viewport. Page-turn regions are real keyboard-accessible buttons. Resizing recalculates spreads.
- Downloaded chapters disable online image-quality changes. Download removal and feed refresh report errors and restore enabled controls after failure.
- Late title/reader loads cannot replace a newer navigation. Cancelled source-link dialogs do not close unrelated dialogs when their requests complete.
- Refresh feeds preserves newly followed feeds and does not resurrect unfollowed entries.
- Proxy Remove is now accurately labeled Reset default. Blank sync configuration has a readable validation message. Update available also reloads safely if another tab already activated the update.

## Browser Exercises

Desktop: navigation, compact grid, rapid Browse filter changes, Updates refresh, keyboard-help close, search source filter, keyboard selection, title opening, save, chapter sorting/find, chapter refresh, source-link cancel, Library navigation, export and import of a test backup, unconfigured Sync actions, and Downloads view.

Phone: saved-title opening, reading-settings open/Done, page mode, reading direction, page turn, next/previous chapter (including disabled first-chapter Previous), scroll mode, fit height, chapter selector, and horizontal-overflow checks.

## Limits

No real cloud records were deleted and no authentication emails were sent during this audit. Live Supabase sign-in, cloud deletion and cross-device actions still require the user's configured project. MangaDex remains externally blocked through the deployed proxy. This is a focused primary-workflow audit, not a claim that every possible data/error combination has been exercised.
