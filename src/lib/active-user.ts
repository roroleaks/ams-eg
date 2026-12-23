import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertActiveAccount } from "@/lib/account-status";

/**
 * Signed in AND not suspended. Every server function uses this instead of
 * requireSupabaseAuth; active-user.test.ts fails if one does not.
 */
export const requireActiveUser = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    await assertActiveAccount(context.supabase, context.userId);
    return next();
  });
