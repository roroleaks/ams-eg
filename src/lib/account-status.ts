import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const ACCOUNT_BLOCKED_MESSAGE =
  "Your account is suspended. Contact your administrator for access.";

/**
 * Throws unless the account may use the app. A missing profile is a new user whose
 * row is still being created; a failed read is refused, because access cannot be confirmed.
 */
export async function assertActiveAccount(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from("profiles")
    .select("status")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    console.error("account status check failed", error.message);
    throw new Error("We could not confirm your account status. Please try again.");
  }
  if (data && data.status !== "active") throw new Error(ACCOUNT_BLOCKED_MESSAGE);
}
