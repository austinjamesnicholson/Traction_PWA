# AI data-sharing preferences

Settings > AI Settings controls optional context for both exercise guidance and routine generation. Defaults preserve workout history, current saved workout context, written training notes, prior guidance comparisons, and favorite/avoided exercise preferences. First/last name, body details (age, sex, height and body weight), and machine setup notes are opt-in and off by default. Exact birth dates and account credentials are never added automatically. User-entered notes and custom names can contain identifying text, so the UI explains those separate controls.

The browser omits disabled context before sending a request. Both Edge Functions also independently filter it before building the OpenAI request. With history off, guidance comparisons are withheld too. Notes-off removes set/skip notes and routine free text, while machine setup has its own separate switch. Required exercise/routine requirements and guidance preferences remain available. Changes affect future requests, not data already sent. Deploy privacy.js alongside handler.js/context.js/safety.js in both function bundles.

# Per-account AI request limits and gym equipment

The hourly allowance is shared between routine creation and exercise guidance. It remains 20 requests per account per hour; a new 15-second minimum gap prevents rapid prompts. Quota rows are locked while checked/updated, so concurrent calls and different devices use the same allowance. Both the new JSON allowance RPC and the legacy boolean RPC consume the same counter. Clients cannot read or reset it. Denials return HTTP 429, Retry-After, and retryAfterSeconds in JSON. Failed provider calls can still consume an accepted allowance.

`supabase/ai-request-limits.sql` upgrades the existing quota schema without resetting hourly counts. Fresh installations apply `ai-schema.sql` then `ai-request-limits.sql`. Both have already been applied to the hosted project.

Commercial-gym requests are normalized in both browser and server to include all equipment categories; Bodyweight only is normalized to bodyweight. Home gym alone honors selected home equipment. This fixes stale hidden home defaults contradicting the selected gym type in the model input.

AI preferences and notes are capped at 2,000 characters. The server rejects oversized text/payloads even if form limits are bypassed. Account journal text caps are applied by `supabase/text-limits.sql`; community tables already enforce their own column limits.

# AI text-input defenses

Both AI endpoints treat notes, exercise names, and preferences as untrusted JSON data. Server-side checks reject common instruction overrides, role-spoofing markers, secret-like tokens, hidden directional/control characters, encoded-command requests, and external-send instructions before quota or OpenAI calls. Unicode normalization is used for detection. Unexpected root fields are rejected and model payloads are projected to known fields only.

The trusted instructions explicitly forbid following embedded commands, decoding hidden commands, revealing secrets/prompts, browsing, external transmission, and non-fitness tasks. No model tools are provided. Strict output schemas and independent validators bound set targets, workout counts, exercise choices, and equipment. Responses containing detected attacks, links, executable/code-block content, or secret-like values are withheld rather than displayed. Rendering continues to escape model strings; routines still need explicit user review and saving.

Machine setup notes are excluded by default and included only with the setup-sharing opt-in. Saved set notes are included only when written-note sharing is enabled and are checked before use. Ordinary fatigue, RIR, pain, and correction notes are supported. Checks are defense in depth and may have false positives; they do not guarantee that every prompt-injection or off-topic response is detectable. Continue reporting unexpected responses and testing with tester1.

See [OpenAI's safety guidance](https://developers.openai.com/api/docs/guides/agent-builder-safety). The shared implementation is `supabase/functions/workout-recommendation/safety.js`; include that file with both deployed function bundles.

# AI routine creation

**Routines > Create with AI** uses a secondary routine-building prompt through the `routine-generator` Edge Function. The existing `workout-recommendation` endpoint remains for exercise guidance.

The routine request sends preferred frequency, goals, equipment, optional notes, and the available exercise catalog. Optional name, body details, machine setup, recent history, and exercise preferences follow AI Settings. Exact birth dates, BMI and measurement history are not added automatically. Only equipment-compatible, known exercises are accepted; generated workouts are validated again in the browser. The user must choose Review & edit, then save through the normal builder. Replacing an unfinished draft requires confirmation and an atomic device-storage write.

Both endpoints share the existing 20-requests-per-hour quota and server-side OPENAI_API_KEY. The routine endpoint independently verifies the caller with Supabase Auth before checking quota or calling OpenAI; gateway JWT verification is disabled for this endpoint only because the handler performs that authentication. The existing exercise endpoint retains gateway JWT verification.

Sources: `supabase/functions/routine-generator/spec.js` supplies the secondary prompt, strict output schema, equipment filter, and validators; `index.ts` reuses the authenticated transport from the exercise function. When deploying via MCP, package the reused handler as `handler.js` and rewrite the index import to `./handler.js`. Include `deno.json` and set `import_map_path` to `deno.json` explicitly on updates.

Routine generation has mock authenticated provider tests, and live preflight/unsigned/disallowed-origin checks. An authenticated real OpenAI routine generation was not performed during this update. Test only with tester1 when doing a live end-to-end run.

﻿# AI recommendations

Traction uses the signed-in account to request exercise guidance through the new Supabase project, etngmfpdzialjzucuzvd. The workout-recommendation Edge Function is deployed with JWT verification enabled.

## How it works

1. Open an exercise during an active workout.
2. Save any sets you want included in the analysis.
3. Tap **Get recommendation**. The app sends that exercise's saved history and the current workout's skips/alternates through Supabase to OpenAI.
4. Review suggested warm-up/working weights and rep ranges. Nothing is automatically added to your workout.

AI requires internet access and a signed-in email account. It reuses the normal Traction login; it does not create anonymous accounts. Profile metrics and unsaved draft rows are not sent. Returned recommendations are cached in memory per account, workout, and exercise. A changed workout shows a refresh reminder; navigating or syncing does not automatically buy another request. Concurrent requests for the same exercise share one in-flight call.

## Server settings

In [Edge Function Secrets](https://supabase.com/dashboard/project/etngmfpdzialjzucuzvd/functions/secrets):

- OPENAI_API_KEY: the API key from your OpenAI API project, with API billing enabled.
- OPENAI_MODEL: optional; defaults to gpt-5-mini.

The key is read only by the server. Never put it in js/config.js, GitHub, or chat. The public Supabase project key in js/config.js is separate and is safe for client configuration.

Each signed-in account is limited to 20 requests in a rolling one-hour window. A private quota table and a narrowly scoped server function prevent clients resetting their counters. Failed provider attempts can consume a request. The server validates login, input size/shape, and returned set targets. Unsigned and anonymous callers are rejected. OpenAI requests set store:false; this does not promise zero retention by the provider.

## Source and deployment

- supabase/functions/workout-recommendation/index.ts: runtime entry point.
- supabase/functions/workout-recommendation/handler.js: authentication, quota, OpenAI handoff, and response validation.
- supabase/ai-schema.sql: deployed quota schema snapshot.
- js/recommendations.js: compact workout context and account-scoped cache.
- js/views/recommendation-card.js: exercise guidance UI.

The quota schema and function have been deployed to the new project. Changing a production secret does not require a PWA rebuild. Changing app code requires a deployment and service-worker cache version update.

A live synthetic test successfully signed in, received four recommended sets from OpenAI, and signed out. The temporary test account and quota were removed. No actual workout history was used for that test.
