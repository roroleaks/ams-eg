import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireActiveUser } from "@/lib/active-user";

const Input = z.object({
  query: z.string().min(1).max(500),
  /** The search's own vector, when semantic search is available. */
  vec: z.array(z.number().finite()).length(512).nullable(),
});

/** Searches the PDFs that admins uploaded and indexed. */
export const searchUploadedDocuments = createServerFn({ method: "POST" })
  .middleware([requireActiveUser])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { permissionDenied, clientKey, enforceRateLimit } = await import("@/lib/ai-guard.server");
    if (await permissionDenied(context, "can_search")) {
      throw new Error("Search permission is disabled for your account");
    }
    enforceRateLimit(clientKey("uploads", context.userId), 240, 5 * 60_000);
    const { searchUploadedPassages } = await import("@/lib/uploaded-docs.server");
    return { passages: await searchUploadedPassages(context.supabase, data.query, data.vec) };
  });
