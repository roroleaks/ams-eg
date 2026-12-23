import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireActiveUser } from "@/lib/active-user";
import { stripIdentifiers } from "@/lib/clinical-text";
import { getLovableApiKey } from "@/lib/lovable-api-key";

const Input = z.object({ query: z.string().min(1).max(500) });

export const embedQuery = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Input.parse(d))
  .middleware([requireActiveUser])
  .handler(async ({ data, context }) => {
    const { permissionDenied, clientKey, enforceRateLimit } = await import("@/lib/ai-guard.server");
    if (await permissionDenied(context, "can_search")) {
      throw new Error("Search permission is disabled for your account");
    }
    enforceRateLimit(clientKey("embed", context.userId), 240, 5 * 60_000);

    // The AI service gets the wording, without contact details, numbers, ages or titled names.
    const input = stripIdentifiers(data.query);
    if (!input) return { vec: null as unknown as number[] };

    const key = getLovableApiKey();
    // AI embeddings only exist in the deployed (published) runtime. Lovable's
    // preview has no key, so degrade to keyword search instead of hard-failing.
    if (!key) return { vec: null as unknown as number[] };
    const res = await fetch("https://ai.gateway.lovable.dev/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: "openai/text-embedding-3-small",
        input,
        dimensions: 512,
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`embed ${res.status}: ${t.slice(0, 200)}`);
    }
    const j = (await res.json()) as {
      data: { embedding: number[] }[];
    };
    const v = j.data[0].embedding;
    // L2-normalize
    let n = 0;
    for (let i = 0; i < v.length; i++) n += v[i] * v[i];
    n = Math.sqrt(n) || 1;
    return { vec: v.map((x) => x / n) };
  });
