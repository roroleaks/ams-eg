import { useState } from "react";
import { Pill, ZoomIn } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getProductImage } from "@/data/product-images";
import { cn } from "@/lib/utils";

/** Large product photo on a soft brand-coloured stage. Click or tap to see it full size. */
export function ProductPhoto({
  product,
  className,
  imageClassName,
}: {
  product: string;
  /** Size of the stage. */
  className?: string;
  /** Height of the bottle inside it. */
  imageClassName?: string;
}) {
  const [zoomed, setZoomed] = useState(false);
  const src = getProductImage(product);

  if (!src) {
    return (
      <div className={cn("product-stage grid place-items-center", className)}>
        <Pill className="h-16 w-16 text-muted-foreground/40" />
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setZoomed(true)}
        aria-label={`Enlarge photo of ${product}`}
        className={cn(
          "product-stage group/photo relative grid w-full cursor-zoom-in place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          className,
        )}
      >
        <img
          src={src}
          alt={product}
          loading="lazy"
          decoding="async"
          className={cn(
            "product-shadow h-60 w-auto object-contain transition-transform duration-300 group-hover/photo:scale-[1.03] motion-reduce:transition-none",
            imageClassName,
          )}
        />
        <span
          aria-hidden="true"
          className="absolute bottom-3 right-3 grid h-8 w-8 place-items-center rounded-full bg-card/90 text-brand-blue shadow-sm ring-1 ring-border"
        >
          <ZoomIn className="h-4 w-4" />
        </span>
      </button>

      <Dialog open={zoomed} onOpenChange={setZoomed}>
        <DialogContent className="max-w-[min(94vw,34rem)] gap-3 rounded-2xl p-5">
          <DialogTitle className="pr-8 text-brand-blue">{product}</DialogTitle>
          <DialogDescription className="sr-only">Full-size product photo</DialogDescription>
          <div className="product-stage grid place-items-center rounded-xl p-4">
            <img
              src={src}
              alt={product}
              className="product-shadow max-h-[72vh] w-auto max-w-full object-contain"
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
