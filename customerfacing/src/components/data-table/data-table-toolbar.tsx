"use client"

import { X } from "lucide-react"
import type { Table } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DataTableFacetedFilter,
  type DataTableFilterOption,
} from "./data-table-faceted-filter"

export interface DataTableFilterableColumn {
  /** The column's id - must match a `ColumnDef.id` (or the accessorKey, which TanStack uses as the id by default). */
  id: string
  title: string
  options: DataTableFilterOption[]
}

interface DataTableToolbarProps<TData> {
  table: Table<TData>
  enableGlobalFilter?: boolean
  searchPlaceholder?: string
  filterableColumns?: DataTableFilterableColumn[]
  customFilters?: React.ReactNode
}

/**
 * The search/filter row - the one part of the table most pages actually
 * need to customize. Built from three independent, optional pieces (global
 * search, per-column "single" filters, arbitrary custom filters passed in as
 * a prop) so a page can use any subset, in any combination, without forking
 * this component.
 */
export function DataTableToolbar<TData>({
  table,
  enableGlobalFilter = true,
  searchPlaceholder = "Search...",
  filterableColumns = [],
  customFilters,
}: DataTableToolbarProps<TData>) {
  const isFiltered =
    table.getState().columnFilters.length > 0 || !!table.getState().globalFilter

  return (
    <div className="flex flex-wrap items-center gap-2">
      {enableGlobalFilter && (
        <Input
          placeholder={searchPlaceholder}
          value={(table.getState().globalFilter as string) ?? ""}
          onChange={(event) => table.setGlobalFilter(event.target.value)}
          className="h-8 w-[180px] lg:w-[240px]"
        />
      )}

      {filterableColumns.map((column) => {
        const tableColumn = table.getColumn(column.id)
        if (!tableColumn) return null
        return (
          <DataTableFacetedFilter
            key={column.id}
            column={tableColumn}
            title={column.title}
            options={column.options}
          />
        )
      })}

      {customFilters}

      {isFiltered && (
        <Button
          variant="ghost"
          size="sm"
          className="h-8 px-2 lg:px-3"
          onClick={() => {
            table.resetColumnFilters()
            table.setGlobalFilter("")
          }}
        >
          Reset
          <X />
        </Button>
      )}
    </div>
  )
}
