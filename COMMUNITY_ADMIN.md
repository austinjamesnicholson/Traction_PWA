# Feedback and exercise review

Open the Traction_PWA project's [Supabase Table Editor](https://supabase.com/dashboard/project/etngmfpdzialjzucuzvd/editor).

## Tester feedback

Open `traction_feedback`, filter `status` to `new`, and read `message` and `page`. You can mark a row `reviewed` or `resolved`. Testers can submit feedback and read only their own rows; they cannot change review status. Feedback contains text and a screen name, not an automatic export of workout or profile data.

## Exercise requests

Open `traction_exercise_requests`. A request may contain just a name. Complete its primary muscles, movement type, equipment, secondary muscles, and the general description in `notes`. Never publish personal seat heights, pin positions, or other user-specific machine setup. `admin_notes` is visible to the person who submitted the request. Use `declined` for a request you do not want to publish.

To publish a completed request, open SQL Editor and run this with the request's actual ID:

```sql
select public.publish_traction_exercise('REQUEST_UUID_HERE'::uuid);
```

This validates and copies the exercise into `traction_master_exercises` and marks the request approved in one transaction. Incomplete or duplicate names fail without approving the request. The function is restricted to admin/service-role execution, never ordinary app users. Do not put service-role credentials into the PWA.

In the app, users open **History > By exercise > Add or request an exercise > Refresh shared library** to download published additions. The downloaded definitions are saved in their private journal for offline use. Personal exercises are available immediately to their owner; sending a request alone does not publish it.

## Setup

Existing projects apply `supabase/community-schema.sql` once. It has already been applied to the hosted Traction_PWA project. A fresh project applies `schema.sql`, `ai-schema.sql`, `ai-request-limits.sql`, `text-limits.sql`, and `community-schema.sql`. Routines are included in the current base schema; `routine-schema.sql` is for older installations only.

Any live test records must be associated with `tester1`. Automated tests use in-memory fixtures. The new access rules were tested with tester1 in a rolled-back transaction, leaving no test feedback or requests behind.
