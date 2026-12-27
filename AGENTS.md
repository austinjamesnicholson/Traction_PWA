# Traction PWA development

- Keep the original Traction repository unchanged; implement PWA changes here.
- Explain changes simply; the user's coding experience is limited.
- After every completed push, report the published short Git commit number and verify the Home version label when the Pages deployment completes.
- Any test data written to the live Supabase project must belong to the existing `tester1` account. Do not add test workouts, routines, profile changes, or other test records to personal accounts. Do not create temporary live test users. If `tester1` cannot be identified unambiguously, use isolated local mocks until its identity is confirmed.
- Automated tests may use isolated in-memory fixtures. They must not contact the live database or create real accounts.

- Avoid horizontal scrolling throughout the app. Prefer wrapping or shrinking responsive layouts. In the routine builder, Add option must stay beside selected exercises at every screen width.

- Whenever AI prompt instructions, safety instructions, request settings, payload context, or response schemas change, run `npm run prompts` and commit the updated text examples in `docs/ai-prompts/`. `npm run check` rejects stale examples.

- Maintain tester1 as a complete, current example journal whenever adding or changing persisted data fields or features. Update `scripts/tester-fixture.mjs` and its coverage tests, preview/validate the transformed journal locally, then refresh only the existing tester1 cloud document with an expected-revision check and verify it. Fill missing metadata without overwriting existing logged values or deleting records. Preserve legacy scales. Include realistic examples of all current journal features; label synthetic AI guidance clearly. Never seed device-only drafts into cloud storage, master exercise rows, real users, or request/feedback queues.
