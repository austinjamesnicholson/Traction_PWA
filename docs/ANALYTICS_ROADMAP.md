# Performance analytics implementation plan

Traction should help users make sustainable progress toward their goals. Volume and estimated strength retention are descriptive tools, not scores for workout quality, fatigue, recovery, or muscle growth.

## Repository audit and compatibility

- `js/store.js` and `js/sync.js` already persist an account-owned JSON journal with revision checks. Optional raw set fields fit that document; no table migration or history rewrite is needed. Existing IDs, row timestamps, order, set types, private machine setup, and recommendation-to-actual links are reused.
- `js/exercise-log.js` timestamps currently identify row entry. They must stay intact. New `setStartedAt` and `completedAt` events distinguish physical set timing. Completion-to-start rest is measured; completion-to-completion or row-entry intervals are estimated. Missing, batch-entry, interrupted, or unusually long intervals are unavailable. No ticking background timer is required.
- The previous five-level effort labels differ from the roadmap. Existing values retain their definitions, as do six/ten-level records. New selections use `effortModel: rir-v1`: Very easy, Moderate, Challenging, Near failure, Failure. Only levels 3–5 have a precise heuristic RIR conversion (2, 1, 0).
- Weight entry currently uses pounds. The analytics engine can normalize pounds/kilograms independently; a complete kilogram entry/display preference is deferred rather than partially changing UI units.
- `js/charts.js` currently draws two SVG charts. It lacks date axes, 3D controls, effort colors, filters, and selectable metrics. Keep it working while introducing the new charts. Existing small SVG primitives and the responsive shell can be reused.
- `js/recommendations.js` and the recommendation Edge Function already bound history, validate structured requests/results, enforce authentication and rate limits, and archive targets. Keep those protections. Send the raw effort definition so old/new scales remain distinguishable; do not send experimental derived metrics yet.

## Phase 1 — raw data foundation

Add optional exercise identity, units, original set number, timing/rest source, prescribed rest (separate), setup comparison key, resistance mode, and quality flags. Validate optional metadata in imports, drafts, and saves. Keep raw values as the source of truth and never populate historical completion/rest or RIR by guessing.

The set-entry timing disclosure offers Start set, Complete set, Clear timing, and a pain/technique/interruption reason. Saving remains explicit. Private setup text remains in the user's journal; the comparison key is not sent to AI. Effective resistance for bodyweight/assisted/bands/unknown exercises is unsupported initially.

Acceptance: historical records survive; draft/edit/save round trips preserve metadata; effort versions remain distinct; timing survives suspension through timestamps; unavailable rest is null, never a zero default. Maintain the complete tester1 fixture and verify the expected-revision cloud refresh.

## Phase 2 — reusable calculations

`js/analytics/` provides pure, versioned, configurable calculations and standardized per-exercise/session summaries. Preserve full precision and return null for unavailable metrics. Derived values are recalculated, not written into historical records.

Implement volume (working + drop, separate drop contribution), volume retention against first working set, Epley e1RM, effort-adjusted e1RM, and Estimated Strength Retention against the first eligible working set. Require two eligible sets for retention. Exclude warmups, drops, ambiguous effort definitions/levels 1–2, high possible reps (initial limit 12), unsupported resistance, pain/technique limitations, and mismatched known setups. Keep original set numbers and excluded gaps; allow values above 100%; never sum e1RM estimates.

Test all six reference sessions and the detailed December 7 values. Also test legacy/missing inputs, unit conversion, one-set/warmup/drop sessions, exclusions, baseline identity, edits/deletes, rest interruptions, and increasing retention.

## Phase 3 — Strength History chart

Implemented in `js/charts/strength-data.js`, `strength-svg.js`, and `strength-history.js`, with a full-width responsive chart in exercise history and exercise logging. The renderer projects 3D geometry into SVG, requiring no third-party dependency or WebGL. Four views, working/warmup/drop/unknown filters, date bounds, lb/kg display conversion, independent guides, reset, mouse/keyboard rotation, opt-in touch rotation, point details, notes, and overlapping-point selection are available. Detailed controls collapse to preserve chart space. Previous effort definitions appear gray rather than being silently mapped to the new RIR scale. Existing tester1 reference and timing/context examples already cover this feature; no new persisted fields or cloud-data refresh is required.

Validation: all 155 automated tests pass, including chart controls, real date spacing, unit conversion, empty/single/bodyweight/legacy cases, duplicate coordinates, owner changes, frame cleanup, the complete tester fixture, 5,000 valid sets, and projection bounds at widths 280–1100. Native Chrome preview confirmed the four views, mouse rotation, selected-set notes, and narrow/desktop layouts. Actual iPhone PWA touch behavior remains a device validation item. New assets are included in offline cache version 24; AI prompts and saved records are unchanged.

- Axes: **X date, Y weight, Z reps**. One point per set; effort determines color. Working sets default; warmups/drops optional.
- Views: 3D, Weight vs Reps, Date vs Weight, Date vs Reps. Preserve actual date spacing.
- Toggles: iso-weight lines (default on), iso-weight planes, vertical projections.
- Touch/pointer rotation, reset, accessible point selection, overlapping-point chooser, and full set details including notes. Scale axes to visible data.
- First prototype with the existing buildless/offline architecture. Before adding a library assess license, size, mobile performance, touch behavior and caching. Deliver a functional 2D fallback and avoid page horizontal scrolling.

## Phase 4 — Set Performance chart

- Replace the name Fatigue with **Set Performance**. Axes: **X original set number, Y date, Z selectable metric**.
- Metrics: volume load (default), volume retention, e1RM, effort-adjusted e1RM, Estimated Strength Retention.
- Views: 3D, Set vs Metric, Date vs Metric, Date vs Total Volume. No Date vs Set view. Total Volume always sums actual volume regardless of selected metric, with a zero-based axis.
- Stable per-session colors for points, lines, planes and legends; filter dates/sessions. Toggle projections, session lines and planes; disable irrelevant controls in 2D views.
- Show missing values as gaps, percent baseline at 100%, uncapped retention, distinguishable drops, accessible labels, and point details including rest/source and exclusions. Use Phase 2 exclusively for new calculations.

## Phase 5 — longitudinal context

Separate starting-strength trends from within-session retention. Compare matched exercises/setup, goals, set counts, rep ranges, effort, rest and exercise order. Use a configurable minimum of approximately five comparable sessions before describing a personal baseline. Classify starting performance and retention separately as improving, stable, declining, variable or insufficient data. Use robust rolling trends; one poor workout is not a diagnosis or automatic deload trigger.

## Phase 6 — coaching integration after validation

Supply bounded summaries generated by the analytics engine, including availability and descriptive confidence. Keep raw notes untrusted. AI should explain observations briefly, suggest a focused adjustment and define what to monitor next. Compare archived targets with subsequent outcomes without claiming causality. Never invent missing effort/rest/recovery, require training through pain, or silently overwrite history. Update `docs/ai-prompts/` whenever the request package changes.

## Phase 7 — validation and rollout

Use the six-session fictional Bench Press reference as an idempotent tester1 example, intentionally without rest. Preserve all previous tester records and personal accounts. Extend examples whenever persisted fields/features change. Verify offline assets, imports, prompt examples and unit tests, then desktop/iPhone PWA interactions, themes, rotation/selection/overlaps, page scrolling, background return and update activation before declaring chart rollout complete.

Deferred: universal effectiveness/hypertrophy/fatigue/recovery scores, cross-exercise retention rankings, predictive muscle growth, or automatic deloads based only on retention.

## Initial foundation validation — December 9, 2026

Phases 1–2 are implemented as the initial foundation; charts and longitudinal interpretation remain scheduled above. Automated coverage includes the six reference session totals, December 7's detailed metrics, November 30's uncapped volume retention, metadata validation, draft/save/edit round trips, missing/legacy effort, RIR limits, exclusions, setup mismatches, units, duplicate IDs, missing/rest interruption handling, and AI request boundaries. Existing authentication, sync, routine, history and PWA tests remain in the suite.

The tester1 refresh preserves every original field on all 612 existing sets and adds 23 fictional example sets across seven completed example sessions. Eighteen sets form the six-session Bench Press reference with rest deliberately unavailable; the separate timing/context example covers measured and estimated rest and quality flags. The cloud document was refreshed with an expected-revision check (27 → 28) and verified equal to the locally validated fixture. No personal-account data was changed.

The existing recommendation service now distinguishes raw effort definitions and bounded set-quality flags; experimental derived metrics remain excluded. Prompt examples were regenerated. Offline cache version is 23. Automated tests do not establish iPhone visual/touch validation; that remains required for the chart rollout.
