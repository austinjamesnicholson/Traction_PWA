import test from "node:test";
import assert from "node:assert/strict";
import { cloudServices } from "../js/cloud-services.js";
import { feedbackDraftKey } from "../js/views/feedback.js";
test("feedback and exercise submissions bind ownership to the signed-in account and whitelist fields", async () => {
  let owner = "tester";
  const writes = [];
  const client = {
    from: (table) => ({
      upsert: async (data) => {
        writes.push({ table, data });
        return { data: null, error: null };
      },
      insert: async (data) => {
        writes.push({ table, data });
        return { data: null, error: null };
      },
    }),
  };
  const c = cloudServices({ client: () => client, owner: () => owner });
  await c.submitFeedback({
    id: "sample",
    message: "Test feedback",
    page: "profile",
    user_id: "someone-else",
  });
  assert.equal(writes[0].data.user_id, "tester");
  assert.equal(writes[0].table, "traction_feedback");
  await c.submitExerciseRequest({
    name: "Incomplete request",
    status: "approved",
  });
  assert.equal(writes[1].data.user_id, "tester");
  assert.equal(writes[1].data.status, undefined);
  assert.equal(writes[1].data.primary_muscles, "");
  owner = null;
  await assert.rejects(
    () => c.submitFeedback({ id: "x", message: "Test", page: "profile" }),
    /Sign in/,
  );
  assert.equal(writes.length, 2);
  assert.notEqual(feedbackDraftKey("tester"), feedbackDraftKey("other"));
});
test("AI routine responses after an account switch are rejected and provider errors are readable", async () => {
  let owner = "tester",
    finish;
  const client = {
    functions: { invoke: () => new Promise((resolve) => (finish = resolve)) },
  };
  const c = cloudServices({ client: () => client, owner: () => owner });
  const pending = c.requestRoutine({});
  owner = "other";
  finish({ data: { name: "Stale" }, error: null });
  await assert.rejects(() => pending, /account changed/);
  const failing = cloudServices({
    owner: () => owner,
    client: () => ({
      functions: {
        invoke: async () => ({
          data: null,
          error: {
            context: {
              json: async () => ({ error: "Request allowance reached." }),
            },
          },
        }),
      },
    }),
  });
  await assert.rejects(() => failing.requestRoutine({}), /allowance/);
});
