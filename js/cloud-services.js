import { assertText } from "./text-limits.js";
export function cloudServices({ client, owner }) {
  const connection = () => {
    const c = client(),
      id = owner();
    if (!c || !id)
      throw Error(
        "Sign in to send feedback, request exercises, or create AI routines.",
      );
    return { c, id };
  };
  const read = async (request) => {
    const { data, error } = await request;
    if (error) throw error;
    return data;
  };
  return {
    async socialCommand(command, payload = {}) {
      const { c, id } = connection();
      const result = await c.rpc("social_command", { command, payload })
        .abortSignal(AbortSignal.timeout(20000));
      if (owner() !== id) throw Error("Your account changed.");
      if (result.error) {
        if (result.error.code === "PGRST202") throw Error("Group workouts are not available on the server yet.");
        throw Error(result.error.message || "Friends could not be updated.");
      }
      if (result.data?.error) throw Error(result.data.error);
      return result.data;
    },
    async submitFeedback({ id, message, page }) {
      const { c, id: user_id } = connection();
      if (!message.trim() || message.length > 4000)
        throw Error("Write feedback under 4,000 characters.");
      await read(
        c.from("traction_feedback").upsert(
          {
            id,
            user_id,
            message: message.trim(),
            page: page.slice(0, 100),
            client_version: "pwa-v28",
          },
          { onConflict: "id", ignoreDuplicates: true },
        ),
      );
      if (owner() !== user_id)
        throw Error("Your account changed. Reopen feedback.");
    },
    async submitExerciseRequest(e) {
      assertText(e.description || "", 2000, "Exercise description");
      assertText(e.majorMuscle || "", 160, "Primary muscles");
      assertText(e.minorMuscle || "", 160, "Secondary muscles");
      assertText(e.equipment || "", 80, "Equipment");
      const { c, id: user_id } = connection();
      if (!e.name?.trim() || e.name.length > 120)
        throw Error("Enter an exercise name under 120 characters.");
      await read(
        c.from("traction_exercise_requests").insert({
          user_id,
          name: e.name.trim(),
          primary_muscles: e.majorMuscle || "",
          secondary_muscles: e.minorMuscle || "",
          movement_type: e.type || "",
          equipment: e.equipment || "",
          notes: e.description || "",
        }),
      );
      if (owner() !== user_id)
        throw Error("Your account changed. Reopen Exercises.");
    },
    async exerciseRequests() {
      const { c, id } = connection();
      const rows = await read(
        c
          .from("traction_exercise_requests")
          .select("id,name,status,created_at,admin_notes")
          .eq("user_id", id)
          .order("created_at", { ascending: false })
          .limit(100),
      );
      if (owner() !== id) throw Error("Your account changed.");
      return rows;
    },
    async masterExercises() {
      const { c, id } = connection();
      const rows = await read(
        c
          .from("traction_master_exercises")
          .select(
            "name,primary_muscles,secondary_muscles,movement_type,equipment,notes",
          )
          .order("name")
          .limit(500),
      );
      if (owner() !== id) throw Error("Your account changed.");
      return rows;
    },
    async requestRoutine(payload) {
      const { c, id } = connection();
      const { data, error } = await c.functions.invoke("routine-generator", {
        body: payload,
        timeout: 80000,
      });
      if (owner() !== id)
        throw Error("Your account changed. Reopen the AI routine builder.");
      if (error) {
        let message = "Routine generation failed. Please try again.";
        try {
          const body = await error.context?.json();
          if (typeof body?.error === "string") message = body.error;
        } catch {}
        throw Error(message);
      }
      return data;
    },
  };
}
