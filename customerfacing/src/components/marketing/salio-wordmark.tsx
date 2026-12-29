import { cn } from "cn";

export function SalioWordmark({
  className,
  size = "default",
}: {
  className?: string;
  size?: "default" | "lg";
}) {
  return (
    <span
      className={cn(
        "inline-flex flex-col leading-none font-semibold tracking-tight text-foreground",
        size === "lg" ? "text-display-sm" : "text-body-lg",
        className
      )}
    >
      Salio
      <span
        className="mt-0.5 h-[2px] w-6 bg-[var(--brand-accent)]"
        aria-hidden="true"
      />
    </span>
  );
}
