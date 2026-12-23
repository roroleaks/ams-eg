import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";

/** Signed-out screens: large AMS logo on the left, the form on the right (stacked on phones). */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="brand-backdrop min-h-screen">
      <div className="mx-auto grid min-h-screen max-w-6xl content-center items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-16">
        <div>
          <BrandLogo className="h-28 sm:h-36 lg:h-60" />
          <p className="mt-8 hidden max-w-md text-2xl font-semibold leading-snug tracking-tight text-brand-blue lg:block">
            The right AMS product for every patient complaint
          </p>
          <p className="mt-3 hidden max-w-md text-base leading-relaxed text-muted-foreground lg:block">
            Official indications, product evidence and peer-reviewed literature for clinicians.
          </p>
        </div>
        <div className="w-full max-w-md lg:justify-self-end">{children}</div>
      </div>
    </div>
  );
}
