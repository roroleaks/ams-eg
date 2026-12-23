import { createServerFn } from "@tanstack/react-start";
import { requireActiveUser } from "@/lib/active-user";
import { clinicalText, UNRECOGNISED_SEARCH } from "@/lib/clinical-text";
import { LogInput } from "@/lib/analytics.schemas";

/** Logs a search for the signed-in user. */
export const logSearch = createServerFn({ method: "POST" })
  .middleware([requireActiveUser])
  .inputValidator((d: unknown) => LogInput.parse(d))
  .handler(async ({ data, context }) => {
    try {
      const { error } = await context.supabase.from("search_analytics").insert({
        query: 
          data.query === UNRECOGNISED_SEARCH
            ? UNRECOGNISED_SEARCH
            : clinicalText(data.query) || UNRECOGNISED_SEARCH,
        result_count: data.result_count,
        mode: data.mode ?? null,
        user_id: context.userId,
      });
      if (error) console.error("logSearch failed", error.message);
    } catch (e) {
      // Never let analytics break the app
      console.error("logSearch failed", e);
    }
    return { ok: true };
  });