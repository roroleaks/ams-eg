import type { ToolContext } from "@lovable.dev/mcp-js";
import { createClient } from "@supabase/supabase-js";
import { assertActiveAccount } from "@/lib/account-status";
import type { Database } from "@/integrations/supabase/types";

/**
 * Wraps an MCP tool so suspended accounts are refused. A connected assistant keeps
 * its own token, so signing the user out of the website does not stop it.
 */
export function activeOnly<I, R>(handler: (input: I, ctx: ToolContext) => R | Promise<R>) {
  return async (input: I, ctx: ToolContext) => {
    try {
      const token = ctx.getToken();
      const userId = ctx.getUserId();
      if (!token || !userId) throw new Error("Sign in to use this tool.");
      const supabase = createClient<Database>(
        import.meta.env.VITE_SUPABASE_URL,
        import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        { accessToken: async () => token },
      );
      await assertActiveAccount(supabase, userId);
    } catch (e) {
      const text = e instanceof Error ? e.message : "Access could not be confirmed.";
      return { content: [{ type: "text" as const, text }], isError: true };
    }
    return handler(input, ctx);
  };
}
