# Traction PWA

A workout journal you can install on your phone or computer. Log workouts offline and sign in to keep saved training history in your private Supabase account.

**App:** https://austinjamesnicholson.github.io/Traction_PWA/

This is a separate implementation of the original Traction iPhone app. The original repository is unchanged.

## Accounts and cloud storage

Open **Profile** and scroll to **Account & sync** beneath your body metrics.

1. Choose **Create account** and enter your email and a password of at least eight characters.
2. Confirm your email, then sign in.
3. Use the same account on your other devices.

Saved workout sessions, set entries, skip notes, alternate exercises, profile metrics, custom routines, and routine selection sync automatically. Changes save locally first and upload when connected. **Sync now** checks immediately. The Profile tab reports pending changes, offline use, errors, and successful cloud saves.

Different records changed on different devices combine automatically. If both devices change the same record, **Profile > Account & sync** asks which conflicting edits to keep. Export a backup before resolving a conflict for an extra copy.

**Exercise drafts stay on the device where you type them.** Press **Save sets** to include them in your saved workout and cloud sync.

Existing device-only workouts stay separate when signing in. To copy them into an account, export a backup while signed out, sign in, then import it in Settings. Nothing is uploaded from another app or old iPhone automatically.

Signing out opens your separate device-only journal. Account caches, including pending changes, stay in this browser for the next sign-in. Use your own device. Clearing browser storage can remove unsynced changes and drafts.

**AI guidance is available for signed-in accounts.** Open an exercise and tap **Get recommendation** to request suggested weights and rep ranges. Relevant saved workout history and notes are sent through Supabase to OpenAI only when requested. Drafts and profile metrics are excluded; guidance never automatically changes logged sets. See [AI_SETUP.md](AI_SETUP.md).

## Workout features

- Home calendar preferences live in Settings. Completed days show a checkmark; scheduled rest days are purple.
- While a workout is active, the Workouts navigation turns green and opens that workout's exercise selection.
- **Settings → Interactive charts** contains the chart guide/touch controls, a live fictional preview, and the universal pounds/kilograms preference. Journal and AI weights remain in pounds internally; display and entry convert to the selected unit.
- Strength History offers **This routine** (matching sessions from its first start) and **All time**. Planned duration does not hide later training data.
- Routine drafts include a planned duration of 1–104 weeks. AI can suggest it when unspecified. The first workout records the start date; copying a routine starts a new plan without inheriting the old start date. Existing routines infer their first start from matching saved sessions until a start date is recorded.

- Dashboard with a rolling seven-day calendar, recent sessions, weighted primary/secondary muscle volume, and a Start/Resume workout button.
- Austin's and Lizzie's routines, all ten original templates, and all 66 exercise definitions.
- Compact workout cards have a top-right Select workout button and expandable numbered exercise previews. Start/resume/finish workouts, select variations, choose alternates, and skip blocks with notes.
- Log pounds, reps, and notes; add/remove rows; recover drafts; see saved/modified/unsaved states. New rows keep chronological entry order through batch saves and cloud sync. Changed exercise saves play a short positive chime.
- Previous-session sets and optional copying into the current draft.
- Weight-versus-reps and fatigue charts with consistent session colors.
- History switches between workouts and exercises, with compact filtered exercise cards, progress charts, and editable saved records.
- Mobile navigation stays at the bottom; icon-only Settings and Profile controls sit at the top right. Skipped workout blocks have orange borders and swapped blocks bright blue borders.
- JSON backup/restore and duplicate-safe import of the original setEntryLibrary.json.

The original circuit and cardio features were placeholders. Individual exercise logging inside circuit blocks is available, but not automatic circuit rotation, GPS, watch/HealthKit integration, or cardio distance entry. See [REVIEW.md](REVIEW.md).

## AI access and text limits

Both AI features share **20 requests per signed-in account per hour**, with **at least 15 seconds between requests**. The server enforces this across devices and returns a wait time when a request is too soon.

Free-text limits are generous but bounded: training/setup/skip notes, exercise descriptions, and AI preferences allow 2,000 characters; feedback allows 4,000; names allow 80 (exercise names 120); muscle fields allow 160. Journal/API validation enforces these in addition to form controls. Password and email fields are also bounded in the browser/client. No arbitrary journal text string may exceed 4,000 characters, and the existing whole-journal/prompt size limits remain in place.

Commercial-gym AI requests advertise full access to machines, cables, dumbbells, and barbells. Only Home gym uses the home-equipment checkboxes. Hidden home choices cannot restrict a commercial-gym request.

## New profile and tester features

- **Profile:** first/last name, date of birth, calculated age, gender, and timestamped height/weight check-ins. Save a changed height/weight or tap **Log measurement** to add a point to the weight and BMI history. Measurement time can be backdated. Saving an older measurement keeps the latest check-in as your current body metrics. Legacy metrics are not assigned invented historical dates.
- **Overview:** greetings vary by local time and use the first name when available.
- **Header:** an active-workout link stays visible on every page. The speech-bubble button opens feedback; failed submissions keep an account-separated draft on the device. Sign in to send it.
- **Private machine setup:** open an exercise in History or an active workout, expand **Your machine setup**, and save your seat, pin, or bench settings. These notes belong to the current journal/account and are excluded from library requests and AI prompts.
- **Personal exercises:** open **History > By exercise > Add or request an exercise**. Complete the fields to save an exercise privately, or submit an incomplete addition request for admin review. Personal exercises work in routines, logs, charts, backups, and account sync. [Admin review instructions](COMMUNITY_ADMIN.md).

## Build a routine

Open **Routines > New routine** for the manual builder, or choose **Create with AI**. AI asks for training frequency, quick-select goals, equipment, and anything else. It creates a draft that you review/edit before saving; it does not alter an existing routine automatically. AI Settings controls optional request context. Name, body details, and machine setup notes are off by default and require opt-in. Exact birth dates and account credentials are never added automatically.

1. Name the routine, then choose Full Body, Push/Pull/Legs, Upper/Lower, Body-part Split, or Custom. The routine name is edited only on this first step.
2. Use **Add workout** to create additional variations (up to 50). Rename individual workouts or mark them as weightlifting, cardio, or other.
3. Tap **Add exercise** and search or filter by body part, region, and movement. **Add option** stays beside the selected exercises and adds an alternative in the same block; choose one when training. The pencil changes a selection and the trash icon removes it.
4. Drag a block's grip to reorder it, or use its Up/Down buttons. Review and save, optionally making it active.

Custom routine cards support edit, copy, activate, and delete. The Routines page always offers New routine; when a draft exists it also offers Continue draft. Starting new asks before discarding the draft. Original routines can be copied into an editable plan. Started workouts retain their original exercise plan even if you edit or delete the routine. Unfinished builder drafts restore on the same device and remain separate for each account; only saved routines sync. Day scheduling is hidden for now; its code and previously saved assignments are retained for future use.

For an existing Supabase installation, apply [supabase/routine-schema.sql](supabase/routine-schema.sql) once; new installations use the updated schema.sql. The hosted Traction_PWA project already has this change.

## Install

On iPhone, open in **Safari > Share > Add to Home Screen**. In Chrome or Edge, use **Install app**. Open online once to cache the app. Sign in online before using your account offline. Mobile navigation reserves the iPhone status-area inset in installed mode.

## Run locally

With Node.js 22 or newer:

```sh
npm start
```

Open **http://localhost:4173**. No build or package installation is needed; the pinned Supabase browser library is included locally with its license.

```sh
npm test
npm run check
```

The GitHub Actions workflow runs checks when main changes and respects the existing Pages publishing mode. With branch publishing, GitHub publishes main automatically. With Actions publishing, the workflow uploads and deploys the checked public files.

## Code layout

- index.html and css/styles.css: navigation, app shell, responsive styling.
- js/app.js and js/views/: routing and individual screens, including accounts.
- js/cloud.js: authentication and network adapter.
- js/sync.js: account caches, offline queue, three-way merging.
- js/store.js: journal validation and device-only storage.
- js/routines.js, js/routine-draft.js, js/exercise-catalog.js, js/routine-drag.js, and css/routines.css: routine plans, private device drafts, exercise filters, reordering, and builder styling.
- js/model.js and js/charts.js: workout calculations and charts.
- js/config.js: public project settings and AI feature switch.
- js/vendor/: pinned Supabase SDK and MIT license.
- data/: 66 exercises and ten templates.
- icons/: supplied Traction artwork as SVG, 192/512/1024 PNGs, an iPhone touch icon, and an Android maskable icon.
- sw.js and js/pwa.js: offline installation and updates.
- supabase/schema.sql: cloud schema and account access rules.
- tests/: workout, account, sync, and offline checks.

After changing app files, increment the cache version in sw.js and include new runtime files in its asset list. See [CLOUD_SETUP.md](CLOUD_SETUP.md) and [VALIDATION.md](VALIDATION.md).

### Exercise preferences and AI prompt examples

In History > By exercise, tap Favorite or Avoid on an exercise card or detail page. Tap the active choice again to return to neutral. Choices are private journal settings and sync with the signed-in account. AI routine drafts favor suitable favorites and exclude avoided exercises; manual routines are unchanged. A compact summary of up to 40 recently performed exercises is included without raw workout notes or machine setup notes.

Readable, generated prompt packages are in `docs/ai-prompts/routine-generation.txt` and `docs/ai-prompts/workout-recommendation.txt`. User data is represented by placeholders. Run `npm run prompts` after changing the prompt package; tests and `npm run check` reject outdated documents.

### Workout-aware guidance and effort tracking

Profile now stores training experience and default working/warm-up counts (3 working + 1 warm-up initially; 1-6 working and 0-2 warm-up supported). The exercise guidance card can override counts; changing a count switches off profile defaults. Recommendations enforce those counts. Training experience and counts also inform AI routine summaries.

Each logged set can record optional effort from 1 (very easy) to 10 (maximum) and a working/warm-up label. Historical effort can be edited without changing original timestamps. Old records remain valid; missing historical effort/type is treated as unknown in AI context.

AI guidance receives up to 64 saved sets across the current workout, with muscle groups, order, effort and set type. Saved history, current-workout context, notes, and prior comparisons follow AI Settings sharing choices. Machine setup notes, name, and body details are opt-in and excluded by default. Unsaved drafts and account credentials are never included automatically. The existing request size and per-account quotas remain enforced.

Recommendations are saved as private journal records in `aiRecommendations`, synchronized and included in backups. Newly logged sets link to the latest recommendation and the matching set type; editing an existing set retains its original link. Up to three recent recommendations with linked actual performance are sent to future guidance. Weight deltas compare to the target; rep deltas are zero within the target range, or the distance outside it. Extra sets without a matching target are identified separately. Saved original targets can be reviewed in History and are never overwritten by actual performance. This is explicit request context, not model training.

### Feedback fixes (December 8)

The profile now offers optional Sex (Male/Female) and no Gender field. The removal migration strips old Gender values without guessing a Sex value, advances cloud revisions, and prevents old clients from reintroducing the retired field. Apply `supabase/migrations/*_remove_profile_gender.sql` after the base schema for a fresh installation.

New effort entries use six labeled levels from Very easy to Failure. Existing 1-10 values retain their legacy scale until explicitly replaced. Dropset is available in logging/history and AI context. Skips include a common reason plus optional notes. AI guidance remains visible after saves and refresh failures, with an explicit stale notice and refresh button. Profile inputs are constrained to their grid cells and stack on phones.

### Exercise Entry SVG design

The header and mobile footer follow the supplied Exercise Entry.svg concept, using vector wordmark/navigation assets. Compact set cards use the supplied flame (warm-up), green diamond (working), and purple down arrow (dropset). Select a Type symbol to change it. Effort is a keyboard-accessible dot strip retaining the existing six-level scale and explicitly marked legacy values, with a Clear control. Saved guidance stays open after returning to the exercise. Private setup notes and previous sets are available in collapsible sections; set saving remains explicit.

### Compact comparison and five-level effort

AI guidance now keeps previous recorded sets beside the target weights and rep ranges, including before guidance is requested. New AI responses use a short history-based justification (240 characters maximum); the caution field is empty unless there is a specific safety concern (160 characters maximum). Older long guidance remains stored, with lengthy notes collapsed. The chart overlay is a separate concept for review, not part of the deployed app yet.

New effort entries use the SVG labels: Very Low / Too Easy, Low / Easy Set, Moderate, High / Near Failure, Very High / Failure. They carry effortScale 5. Existing effortScale 6 and legacy 10 records remain on their original scales and are explicitly labeled; no historical scores are converted. Both AI functions understand all three scales. Prompt example documents are regenerated after these changes.

### Guidance comparison table

The guidance panel uses the available page width and compares set positions in one table: previous weight, reps, original effort scale and note icon, then AI weight/type and reps. Notes open in a read-only popup, preserving line breaks. Missing previous or target sets use a dash; rows do not imply matched set types. Rep ranges use plain ASCII hyphens to avoid the earlier damaged display characters.

### Keeping tester1 current

`tester1@tractionworkout.com` is the only live example-data account. `scripts/tester-fixture.mjs` refreshes a downloaded journal locally, fills missing set metadata without changing logged weights/reps/notes/timestamps, and adds idempotent, clearly labeled examples of current journal features. It preserves recorded legacy effort scores.

Run `node scripts/tester-fixture.mjs private-input.json private-output.json`, inspect and validate the result, then apply only to the confirmed tester1 cloud document with its expected revision and increment the revision. The script itself never connects to Supabase. Never commit raw account exports or put example data into other users, master exercises, feedback/request queues, or cloud drafts. The repository instructions require updating this fixture and its coverage tests whenever persistent data changes.
