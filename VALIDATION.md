## Guidance divider and complete tester journal (2026-12-09)

- Added a faint vertical border at the Previous session / AI targets boundary through both header rows and every data row.
- Audited tester1: 598 existing sets, 597 missing types/scales, and all missing effort. Refreshed only that confirmed account using an expected-revision update (25 to 26). All existing weights, reps, notes, timestamps and ownership references were preserved. No records were deleted.
- Live result: 612 sets across 20 sessions; 175 warm-up, 434 working, 3 dropsets, and zero missing set-type/effort/scale metadata. Includes 1 custom exercise, 1 custom routine with alternatives, 67 private exercise-settings rows, 4 measurements, 5 saved guidance examples, 6 skips and 1 replacement. Synthetic guidance is explicitly labeled. Existing records and active routine were preserved; no cloud drafts or external feedback/library requests were created.
- `npm test`: 131 passing tests. `npm run check`: passed with 68 offline assets. Live readback exactly matches the locally validated fixture, and all 612 sets use effortScale 5.
- Added an idempotent local fixture refresher, validation/coverage tests, and an AGENTS.md requirement to maintain representative tester1 data alongside future schema/feature work. Automated tests use only in-memory fixtures and never contact Supabase. Raw tester exports remain untracked private working files.

## Guidance comparison table (2026-12-09)

- Replaced independent compact lists with a full-width semantic table, grouped Previous session / AI target columns, six requested data columns, and one row per set position. All prior rows remain visible; missing values use an em dash. Target type symbols remain visible. Recorded/recommended order is explicit; warm-ups are not silently reclassified.
- Read-only prior-note buttons open escaped text in the existing modal, preserve newlines, and check both account identity and exercise/session context. Binding runs before sign-in controls and after fresh AI content is rendered.
- Removed literal question marks introduced by prior source encoding from rep display and truncation. Reps use ASCII ranges and units in headers. No model output, stored note, or historical data is rewritten.
- Guidance now uses available width instead of the old 440px heading constraint; the editable set cards keep their existing width. Scoped table rules reset the global Notes-column minimum width and shrink headers/padding on phones without forcing horizontal scroll.
- `npm test`: 129 passing tests. `npm run check`: passed with 68 offline assets and unchanged prompt examples. Tests cover column content, differing prior/target counts, more than eight prior sets, no-AI state, exact rep ranges, per-set note lookup, escaped multiline notes and account switching. Browser/iPhone visual layout remains unverified.

## Compact guidance and five-level effort (2026-12-08)

- Previous recorded sets and AI targets share one compact comparison view. Existing history automatically opens the guidance section before a new request. Targets lead; justification follows. Long archived notes are collapsed without changing stored responses.
- Server enforces new output limits: headline 80, justification 240, optional caution 160 characters. Prompt explicitly excludes step-by-step narration and duplicated targets. Empty caution is supported end-to-end; archived responses remain compatible.
- New effortScale 5 uses the exact SVG labels/hints. Old six- and ten-level values are preserved and explicitly tagged in controls, history and AI payloads. Clear/new-draft behavior uses scale 5. No account records were changed.
- Read-only tester1 queries supplied the private in-conversation concept: recorded Machine Chest Flye sample sessions and the existing saved AI target values. The concept chart is not deployed or included in public app assets. Its warm-up target is separate from the working-set comparison, and missing old set types are disclosed.
- `npm test`: 126 passing tests. `npm run check`: passed with 67 offline assets and regenerated prompt examples. Concept JavaScript was parsed and its weight/reps toggle and effort selection were checked with an isolated DOM stub. Browser and physical iPhone rendering remain unverified. Local tests cover concise-output boundaries, mixed-scale compatibility, prior data before/after requesting AI, and unchanged sync/account separation.

## SVG fidelity corrections (2026-12-08)

- User screenshots identified legacy set-row selectors overriding Notes placement and shared input minimum height stretching the effort controls. The new component now has independent top/bottom layout rows, explicit circular radio dimensions, horizontal Type/Notes alignment, compact proportions, and a 440px maximum width. Supporting save/discard controls remain available below Add set.
- Corrected Workout/History asset mapping. Navigation uses inline SVG with currentColor so every icon follows its label's active/hover state; no permanently highlighted Home stroke.
- Re-extracted the complete reference logo (g2 and g3), including gradient definitions and underline. Removed the previous header icon/wordmark composition. Header action paths share stroke color and non-scaling stroke thickness.
- `npm test`: 123 passing tests. `npm run check`: passed with 67 offline assets. Original vector lockup rendered and inspected. Behavioral tests continue to cover logging and guidance, with added regression coverage for navigation mappings, inherited icon color, full logo use and gradient dependencies. Browser layout and physical iPhone rendering remain unverified because browser access is unavailable in this session.

## Exercise Entry SVG UI update (2026-12-08)

- Inspected the full SVG drawing, including the three off-canvas set-type symbols. Extracted the original paths and outlined the wordmark text so its appearance does not depend on device fonts. Retained the app icon beside the wordmark.
- Updated header actions, mobile bottom navigation, exercise heading/back action, blue guidance disclosure, and compact numbered set cards with symbol-based type selection and a connected effort radio strip. Retained six effort levels and legacy data semantics rather than reinterpreting saved scores as the five positions drawn in the concept.
- Machine notes and previous sets remain available. Saved guidance opens on return after a save. The set controls retain explicit save/discard, field validation, unique radio groups, keyboard-accessible type menu, and no horizontal scrolling in the new grid.
- Original asset rendering verified. `npm test`: 121 passing tests; `npm run check`: passed with 66 offline assets and unchanged prompt examples. New tests cover symbol mapping, unique radio groups, safe text, legacy effort display, type/effort draft handlers, save semantics and guidance restoration. Browser visual inspection was attempted but the browser access host is unavailable; physical iPhone rendering remains unverified. No backend, AI prompt, or account-data changes were made.

## Feedback fixes (2026-12-08)

- Added Dropset across logging, editing, backups, validation and AI context. New effort entries use six labeled levels; old 1-10 values remain explicitly marked as legacy in UI and AI requests.
- Saved AI guidance takes precedence over older memory cache entries. It stays visible after set saves, cache clearing/reload, and failed refreshes; errors use a separate status area. Regression coverage exercises these paths.
- Skip dialog uses required common-reason radio buttons plus optional notes, with structured validation and AI context. Phone profile grids stack, with minimum/maximum input sizing to constrain native date inputs.
- Gender removed from profile UI, serialized journals, merging and saved cloud profiles. Migration advances affected revisions, strips retired fields on subsequent writes, and validates optional Male/Female Sex. No conversion of Gender to Sex. Old local backups are normalized on load.
- `npm test`: 118 passing tests. `npm run check`: passed with 56 offline assets and generated prompt consistency. A live tester1-only transaction verified field removal on writes and was rolled back; zero cloud profiles retain Gender. Feedback submissions now report version pwa-v17 rather than the stale pwa-v12 label.
- Physical iPhone rendering and real authenticated model generation remain unverified. No unrelated personal data or feedback statuses were changed.

## Workout context, effort and saved AI guidance (2026-12-05)

- Profile experience and set-count defaults; exercise-level overrides reuse private synchronized settings. Optional effort (1-10) and set type survive drafts, save, historical editing and sync. Legacy records remain compatible.
- AI receives bounded cross-exercise saved workout context and up to three prior saved recommendation comparisons. Responses must match requested warm-up and working counts. Context fields are validated and allowlisted before OpenAI; existing safety checks, quota and request-size caps remain.
- Original recommendation snapshots and explicit set links are synchronized by ID. Previously logged sets are not retroactively linked; editing a linked set preserves its recommendation and target slot. Comparison slots match working/warm-up types and distinguish extra sets. Guidance is available after reload and in History.
- `npm test`: 114 passing tests. `npm run check`: passed, including 56 offline assets and prompt consistency. A read-only live SQL check confirmed the existing journal constraint accepts the new fields; no migration is required. Automated checks cover defaults/overrides, effort bounds, cross-exercise context, exact output counts, malicious context rejection, immutable targets, linked deltas, refresh/edit behavior, reload/backup, independent merge and account isolation. Prompt documents regenerated from the production builder.
- Browser visual inspection was blocked because Computer Use could not verify the current browser URL on Windows. Physical iPhone testing and a real authenticated OpenAI generation are not claimed. No personal account or live test data was changed.

## Exercise preferences and prompt examples (2026-12-01)

- Added account-private favorite/avoid controls to compact exercise cards and details using the existing synchronized exercise settings collection; setup-note edits preserve preference choices.
- AI routine requests include bounded exercise history summaries and preferences, with avoided exercises removed from both the model catalog and the strict output enum and rejected by result validation.
- Prompt examples are generated from the actual production package builder, redact user data, and are checked for drift by automated checks.
- `npm test`: 108 passing tests. `npm run check`: passed, including generated prompt consistency and 55 offline assets. Local automated verification covers preference persistence/merge, private-note exclusion, history bounds, malformed preferences, avoidance enforcement, and prompt-document consistency. No live user data was modified. Physical iPhone interaction and an authenticated live model generation were not exercised in this update.

# Commercial gym normalization, AI cooldown, and text caps

- Corrected stale hidden home-equipment defaults: Commercial gym sends the full equipment list in browser and server model payloads. Bodyweight stays bodyweight-only; Home gym retains the selected equipment. Regression checks inspect the actual model input.
- Added a 15-second per-account cooldown alongside the existing 20/hour allowance. A row lock serializes quota decisions across concurrent requests; both AI endpoints and the legacy RPC share the counter. HTTP 429 includes retry timing. Existing hourly counts are preserved.
- Added application and database limits for note/preference fields (2,000), feedback/arbitrary journal text (4,000), profile names (80), and exercise properties. Existing table constraints still protect feedback/requests/master rows. All existing journal text was checked before applying the new database constraint; the largest field was 405 characters.
- 105 tests pass. Live rolled-back tester1 tests verified cooldown, old endpoint parity, hourly denial, hour reset, counter privacy, and text-boundary enforcement. No persisted journal or quota test changes remain. Both functions are deployed; offline cache v14 includes 55 shell assets.
- Authenticated real-model generation and physical iPhone UI checks remain unverified; model-payload normalization and quota/error behavior have automated coverage.

# Private setup notes and AI text defenses

- Setup notes are now per-exercise records in the private journal, merged by exercise across devices. Editable on exercise History and workout logs. Original hard-coded defaults were cleared; shared-library settings are never used as personal notes. Existing notes on private custom exercises remain available, including an explicit empty override to clear them.
- Library request descriptions are separate from private setup fields. Shared downloads store their general description separately. Requests and both AI payloads exclude private machine settings.
- Cleared exactly the 10 imported personal settings from traction_master_exercises, matching original name/text pairs; retained all 66 exercise rows. Verified zero shared notes remain. No account journals were modified.
- 101 tests pass. New coverage includes private/account-isolated notes, per-exercise merge/conflict behavior, request/AI exclusions, instruction overrides, role spoofing, zero-width obfuscation, secret patterns, encoded-command requests, exfiltration, unsafe output, unknown input fields, and ordinary training notes. Existing auth/quota/shape/equipment validation remains intact.
- Offline cache v13 contains all 54 shell assets. Both functions use common input/output checks and trusted prompt boundaries, without model tools or automatic writes. These reduce risk and do not establish complete prompt-injection prevention. Provider-level adversarial model testing and physical-device UI checks remain unverified.

# Profile history, AI routines, exercise creation, and tester feedback

- 95 automated tests pass: legacy journal compatibility; timestamped BMI/height/weight and backdated check-ins; DOB age; greetings; personal exercise use in routines and backups; multi-device measurement merges; secondary AI prompt, quota/auth, equipment restrictions, unknown exercise rejection, account-switch protection, and atomic draft replacement.
- `npm run check` verifies syntax/imports, 52 offline assets, original 66-exercise/10-template parity, and icon dimensions. Offline cache v12 includes every new runtime module.
- Hosted migration creates feedback, exercise-review, and shared-catalog tables with RLS, owner-scoped submission/read policies, restricted review/publishing, and supporting indexes. Live tester1 checks verified owner submission/read, partial pending requests, foreign-owner rejection, admin-field denial, publishing denial for app users, and anonymous denial. All test records were rolled back.
- Both Edge Functions are deployed. The new routine endpoint passes live OPTIONS, missing-login (401), and disallowed-origin (403) checks. Authenticated model responses are tested with mocks; no live OpenAI routine request was made. Existing journal/account records were not modified during this update.
- Persistent header workout status and feedback controls are part of the shared app shell. Personal details and measurements never enter the AI routine request. The advisor reports no new table/RLS issues; the pre-existing leaked-password protection warning remains documented below.
- Browser preview/physical iPhone UI testing remains unverified. Shared exercise publishing and admin review are documented in COMMUNITY_ADMIN.md.

# Supplied Traction logo and app icons

- Replaced the favicon SVG and both in-app brand marks with the supplied 1024-square artwork. Exported 192, 512, and 1024 PNGs, the 180-square iPhone touch icon, and the 512-square maskable icon. Original artwork proportions/background are preserved; the Settings gear remains unchanged.
- Visually inspected the 512-square render and iPhone touch export. The centered mark fits inside the maskable safe circle without extra padding. Manifest sizes/imports and all 44 offline assets pass npm run check; all four service-worker tests pass. Cache version v11.
- Installed home-screen icon refresh timing depends on the device/browser; physical-device icon refresh remains unverified.

# Compact workout cards and separate draft actions

- Workouts use compact cards with routine/workout names, Select workout at the top right, and numbered previews that expand above a bottom Collapse control. Alternatives stay grouped; circuit previews are labeled. Previews start collapsed and do not create a session.
- Routine cards omit decorative symbols, reduce padding and type sizes, and summarize long workout lists. New routine and Continue draft are separate controls. New routine warns before discarding an existing new-routine draft; cancellation leaves it intact. Cross-tab and account-switch guards prevent deleting a newer or different account's draft.
- Header uses the original Traction logo and name in place of the route breadcrumb.
- npm test: 84 passing checks, including preview order/grouping/toggling and draft replacement/cancellation/isolation. npm run check covers all 42 offline assets; cache version v9. No live account data was created or changed. Physical iPhone visual testing remains unverified.

# Mobile navigation and unified History

- Mobile main navigation is fixed to the bottom with home-indicator padding. Settings and Profile use labeled, icon-only links at the top right; Profile uses a human-bust icon. Content, toasts, and routine-builder actions reserve space above bottom navigation.
- History switches between workout and exercise views. Exercise progress keeps search and movement/muscle filters, charts, setup notes, and saved sets grouped by session with existing edit controls. Old library links redirect to History's exercise view. The separate Exercise Library navigation entry is removed.
- Exercise cards have compact padding and no fixed minimum height. On phones they use two columns and wrap their contents.
- Skipped workout blocks use orange borders; swaps use bright blue, including after logging the alternate. Undoing a skip or clearing a swap removes its state border.
- npm test: 81 tests pass; new coverage checks History modes, per-session exercise data, edit controls, filtering/progress links, and skipped/swapped states. npm run check verifies 41 offline assets; cache version v8.
- Only isolated local fixtures were used. No live account or journal records were changed. Physical iPhone layout remains unverified.

# Routine builder refinements

- Routine naming appears above format selection and is editable only in the first step. No workouts-per-week input is needed. Formats supply their distinct starting workouts; Add workout creates more variations, up to 50 rather than a seven-day limit.
- Day scheduling is hidden across builder, review, routine cards, and workout selection. SHOW_ROUTINE_SCHEDULE keeps the implementation available for future use. Existing day assignments remain stored; saving unscheduled variations does not require assigning days.
- Exercise blocks use a shrinking grid: selected choices on the left, Add option always on the right. Alternatives wrap inside their block. Workout tabs and mobile navigation wrap instead of scrolling sideways.
- npm test: 78 passing tests, including name-first setup without a count field, preserving variations when returning to setup, drafts/save/copy with more than seven variations, and existing scheduling helpers and data compatibility. npm run check verifies all 41 offline assets. Cache version v7.
- Only isolated mock test data was used; no live account or journal changes were made. Browser preview access remains unavailable, so physical iPhone layout/dragging still requires device verification.

# Profile and Overview simplification

- Combined Profile and Account & sync, with metrics first and account controls beneath. Existing #account links redirect to Profile; sign-in, sign-out, recovery, sync status, and conflict resolution use the combined page.
- Removed the global account banner and the Overview hero and three summary cards. Overview's primary action resumes an in-progress workout or starts a new one when none is active.
- Live test data is restricted to the existing tester1 account, as recorded in AGENTS.md. This change used only isolated local fixtures and made no live account or journal changes.
- npm test: 76 passing tests, including Overview start/resume behavior, combined Profile controls, and password-recovery navigation. npm run check passes for all 41 offline assets.
- Service-worker cache v6 includes these updates. Browser visual and physical-device verification remain unavailable in this session.

# Verification of the routine builder

## Completed in this update

- npm test: 73 passing tests. New coverage includes all five formats and workout counts, weekly day swaps and rest days, exercise alternatives/edit/remove/reorder, combined search filters, routine save/edit conflicts/delete, copying original circuit/cardio plans, legacy journal compatibility, JSON round-trip, two-device sync and account separation, simultaneous routine edits, draft recovery and cross-tab protection, and rendering all builder phases.
- npm run check: syntax, imports, all 41 offline assets, icons, 66 exercises, and ten original templates. Service-worker cache is v5.
- Supabase migration accepts custom routine libraries while retaining existing journal validation, RLS ownership policies, and revision checks. A live rolled-back test verified legacy and custom saves, stale-write rejection, missing-active-routine rejection, and foreign-owner denial. It used synthetic accounts and left no test records.
- Each newly started session stores its own template snapshot. Tests verify that renaming, changing, or deleting a routine preserves active and completed workouts.
- Saved routines use the existing account sync and backups. Builder drafts stay on the originating device in account-separated keys. Concurrent drafts and saved edits cannot silently overwrite newer changes.

## Verification limits

The browser access host was unavailable, so visual browser QA and physical iPhone touch dragging are not verified. Reorder buttons and keyboard controls provide alternatives to dragging. Cardio and other workout days can be planned, but dedicated distance/GPS logging and automatic circuit rotation remain future features.

﻿## Previous AI and exercise-log verification

## Completed

- npm test: 62 passing tests, including timestamp ordering across draft/batch save/cloud merge/reload, legacy timestamp ties, unchanged-save detection, short audio behavior, signed-in AI invocation, account-scoped caches, stale responses, duplicate request coalescing, server validation, CORS, quota, missing configuration, and upstream errors.
- npm run check: syntax/imports, complete 32-entry offline shell, icon dimensions, 66 exercises and ten templates.
- AI Edge Function deployed with JWT verification enabled in etngmfpdzialjzucuzvd.
- Live synthetic sign-in returned HTTP 200; the Supabase-to-OpenAI request returned HTTP 200 and four suggested sets; test sign-out returned HTTP 204. Temporary test account and quota were removed. No actual training data was used.
- Live rolled-back database checks verified: requests 1-20 allowed, request 21 denied, expired quota reset, independent account quotas, anonymous denial, unsigned denial, and prevention of direct counter reset.
- New draft rows have distinct creation timestamps, even when added in the same millisecond. Existing saved timestamps are preserved on edits. Equal legacy timestamps use recorded entryOrder when available; historical ordering already lost before this update cannot be reconstructed automatically.
- Mobile sticky navigation includes the iPhone's top safe-area inset. Browser layouts use zero inset when the browser provides no reserved top area.
- Exercise saves play a short two-note Web Audio chime only after a successful changed-set save, not while typing drafts or on background sync. Unsupported/muted audio cannot prevent saving.
- Service-worker cache bumped to v3; new UI, ordering, and sound modules are included.

## Remaining verification and project advisory

Physical iPhone testing of Dynamic Island spacing, audible playback, installation, and offline use remains unverified. Sound depends on device/browser volume and playback policies. Email confirmation and password-reset delivery retain the previous verification limits; see CLOUD_SETUP.md.

The security advisor reports the project's existing [leaked-password protection is disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No Auth security settings were changed in this update. The new quota table has RLS, an explicit deny policy, and no client table privileges.

The original Traction repository remains unchanged.
