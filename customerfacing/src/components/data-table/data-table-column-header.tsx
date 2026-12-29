"use client"

import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"
import type { Column } from "@tanstack/react-table"
import { cn } from "cn"
import { Button } from "@/components/ui/button"

interface DataTableColumnHeaderProps<TData, TValue>
  extends React.HTMLAttributes<HTMLDivElement> {
  column: Column<TData, TValue>
  title: string
}

/** A plain <span>{title}</span> when the column isn't sortable - this is only ever the header cell for one that is. */
export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <div className={className}>{title}</div>
  }

  const sorted = column.getIsSorted()

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2.5 h-7 data-[state=open]:bg-muted"
        onClick={() => column.toggleSorting(sorted === "asc")}
      >
        <span>{title}</span>
        {sorted === "desc" ? (
          <ArrowDown />
        ) : sorted === "asc" ? (
          <ArrowUp />
        ) : (
          <ChevronsUpDown className="text-muted-foreground/70" />
        )}
      </Button>
    </div>
  )
}
