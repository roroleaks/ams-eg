import { FileText } from "lucide-react";
import type { UploadedPassage } from "@/lib/uploaded-docs.server";

/** Passages from PDFs uploaded in Admin, kept apart from the product recommendations. */
export function UploadedPassages({
  passages,
  error,
}: {
  passages: UploadedPassage[];
  error: boolean;
}) {
  if (error) {
    return (
      <p role="status" className="mt-6 text-xs text-muted-foreground">
        Uploaded documents could not be searched just now.
      </p>
    );
  }
  if (!passages.length) return null;
  return (
    <section className="surface-card mt-8 p-4 sm:p-5" aria-labelledby="uploaded-passages">
      <h2
        id="uploaded-passages"
        className="flex items-center gap-2 text-sm font-semibold text-foreground"
      >
        <FileText className="h-4 w-4 text-primary" />
        From uploaded documents ({passages.length})
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Related passages from PDFs added by your administrators. They do not change the product
        ranking.
      </p>
      <ol className="mt-4 space-y-3">
        {passages.map((p, i) => (
          <li key={i} className="rounded-xl border border-border/70 bg-background p-4">
            <p className="break-words text-xs font-semibold text-foreground">
              {[p.title, p.page ? `p. ${p.page}` : null, ...p.products].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-1.5 break-words text-sm leading-relaxed text-foreground/90">
              {p.text}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
