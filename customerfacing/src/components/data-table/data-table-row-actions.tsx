import * as React from "react"
import { Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import type { ColumnDef, Row } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export interface DataTableRowAction<TData> {
  label: string
  icon?: React.ComponentType<{ className?: string }>
  onSelect: (row: TData) => void
  /** "destructive" styles it red (delete, revoke, ...). */
  variant?: "default" | "destructive"
  disabled?: (row: TData) => boolean
  /** Draws a separator above this action - group a danger zone action away from the rest. */
  separatorBefore?: boolean
}

interface DataTableRowActionsProps<TData> {
  row: TData
  actions: DataTableRowAction<TData>[]
}

/** The "..." menu for one row. Predefined actions (viewAction/editAction/deleteAction below) and fully custom ones are both just DataTableRowAction objects - mix them freely in the same array. */
export function DataTableRowActions<TData>({
  row,
  actions,
}: DataTableRowActionsProps<TData>) {
  if (actions.length === 0) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="data-[state=open]:bg-muted"
          >
            <MoreHorizontal />
            <span className="sr-only">Open menu</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-[160px]">
        {actions.map((action, index) => (
          <React.Fragment key={action.label}>
            {action.separatorBefore && index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuItem
              variant={action.variant}
              disabled={action.disabled?.(row)}
              onClick={() => action.onSelect(row)}
            >
              {action.icon && <action.icon />}
              {action.label}
            </DropdownMenuItem>
          </React.Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Appends a standard "actions" column to a columns array - the usual last
 * entry: `columns={[...yourColumns, createActionsColumn(row => [...])]}`.
 * `actions` can be a static list or a function of the row, for when which
 * actions are available depends on the row's own data (e.g. no "Reopen" on
 * an already-open order).
 */
export function createActionsColumn<TData>(
  actions: DataTableRowAction<TData>[] | ((row: TData) => DataTableRowAction<TData>[])
): ColumnDef<TData> {
  return {
    id: "actions",
    header: () => null,
    cell: ({ row }: { row: Row<TData> }) => (
      <DataTableRowActions
        row={row.original}
        actions={typeof actions === "function" ? actions(row.original) : actions}
      />
    ),
    enableSorting: false,
    enableHiding: false,
    size: 40,
  }
}

// Predefined, common actions - cover the label/icon/variant boilerplate for
// the three that show up on almost every table, while staying exactly the
// same shape as a fully custom action so they compose with one another.
export const viewAction = <TData,>(onSelect: (row: TData) => void): DataTableRowAction<TData> => ({
  label: "View",
  icon: Eye,
  onSelect,
})

export const editAction = <TData,>(onSelect: (row: TData) => void): DataTableRowAction<TData> => ({
  label: "Edit",
  icon: Pencil,
  onSelect,
})

export const deleteAction = <TData,>(
  onSelect: (row: TData) => void,
  options?: { disabled?: (row: TData) => boolean }
): DataTableRowAction<TData> => ({
  label: "Delete",
  icon: Trash2,
  variant: "destructive",
  separatorBefore: true,
  onSelect,
  disabled: options?.disabled,
})
