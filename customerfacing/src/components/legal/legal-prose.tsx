import type { ReactNode } from "react";

export function LegalProse({ children }: { children: ReactNode }) {
  return (
    <div
      className="mx-auto max-w-[70ch] px-6 pt-10 pb-20
        [&>section+section]:mt-10
        [&_h2]:text-body-xl [&_h2]:font-semibold [&_h2]:text-foreground
        [&_p]:mt-3 [&_p]:text-body-md [&_p]:text-muted-foreground
        [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_ul]:text-body-md [&_ul]:text-muted-foreground
        [&_strong]:font-semibold [&_strong]:text-foreground
        [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4"
    >
      {children}
    </div>
  );
}
