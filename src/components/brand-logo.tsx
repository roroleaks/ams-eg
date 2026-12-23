import { cn } from "@/lib/utils";

/** The official AMS logo (vector artwork from the AMS catalogue). Set the size with a height class. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <img
      src="/ams-logo.svg"
      alt="AMS – America Medic & Science"
      width={122}
      height={72}
      className={cn("h-14 w-auto shrink-0 object-contain sm:h-[4.5rem]", className)}
    />
  );
}
