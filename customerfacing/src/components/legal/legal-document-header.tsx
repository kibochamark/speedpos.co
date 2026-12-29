import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { SalioWordmark } from "@/components/marketing/salio-wordmark";

export function LegalDocumentHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mx-auto max-w-[70ch] px-6 pt-10">
      <div className="flex items-center justify-between">
        <Link href="/">
          <SalioWordmark />
        </Link>
        <Link
          href="/"
          className="flex items-center gap-1.5 text-body-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to home
        </Link>
      </div>

      <div className="mt-10 flex items-start gap-3 rounded-md border border-[var(--toast-warning-border)] bg-[var(--toast-warning-bg)] px-4 py-3">
        <TriangleAlert
          className="mt-0.5 size-4 shrink-0 text-[var(--toast-warning-text)]"
          strokeWidth={2}
        />
        <p className="text-body-xs text-[var(--toast-warning-text)]">
          <strong>Draft — pending legal review.</strong> Salio is pre-launch;
          this page has not yet been reviewed by counsel and is not in
          effect. Bracketed text marks facts (legal entity, jurisdiction,
          contact details) still to be confirmed.
        </p>
      </div>

      <h1 className="mt-8 text-display-sm font-semibold text-foreground">{title}</h1>
      <p className="mt-2 text-body-md text-muted-foreground">{description}</p>
    </div>
  );
}
