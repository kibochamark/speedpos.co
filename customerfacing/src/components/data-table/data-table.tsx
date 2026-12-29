"use client"

import * as React from "react"
import {
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
  type Table as TanstackTable,
} from "@tanstack/react-table"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DataTableToolbar,
  type DataTableFilterableColumn,
} from "./data-table-toolbar"
import { DataTablePagination } from "./data-table-pagination"

export interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[]
  data: TData[]

  /** Cross-column search box. On by default - set false to hide it entirely. */
  enableGlobalFilter?: boolean
  searchPlaceholder?: string

  /** "Single filters" - one faceted dropdown per entry, each scoped to exactly one column. */
  filterableColumns?: DataTableFilterableColumn[]

  /** Arbitrary extra filter UI a page defines itself (a date range, a custom toggle, ...), rendered alongside the built-in ones. */
  customFilters?: React.ReactNode

  /**
   * Full override of the whole search/filter row, for when the built-in
   * toolbar doesn't fit at all. Receives the live table instance - build
   * whatever you need from it (`table.getColumn(...)`, `table.setGlobalFilter`, ...).
   */
  renderToolbar?: (table: TanstackTable<TData>) => React.ReactNode

  pageSize?: number
  emptyMessage?: string
}

/**
 * The one reusable table every list screen in the app should use - a thin
 * wrapper over TanStack Table + shadcn's table primitives. Sorting/filtering/
 * pagination state lives here as plain component state (TanStack's own
 * useState-backed row models), not Redux - it's private mechanics for this
 * one table instance, nothing else needs to read or persist it. See
 * brand/frontend conventions for why that's not a Redux violation.
 */
export function DataTable<TData, TValue>({
  columns,
  data,
  enableGlobalFilter = true,
  searchPlaceholder,
  filterableColumns,
  customFilters,
  renderToolbar,
  pageSize = 10,
  emptyMessage = "No results.",
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([])
  const [globalFilter, setGlobalFilter] = React.useState("")

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnFilters, globalFilter },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    initialState: { pagination: { pageSize } },
  })

  return (
    <React.Suspense fallback={null}>
      <DataTableBody
        table={table}
        columns={columns}
        renderToolbar={renderToolbar}
        enableGlobalFilter={enableGlobalFilter}
        searchPlaceholder={searchPlaceholder}
        filterableColumns={filterableColumns}
        customFilters={customFilters}
        emptyMessage={emptyMessage}
      />
    </React.Suspense>
  )
}

/**
 * Split out so the Suspense boundary above actually demarcates a dynamic
 * hole for Next's prerenderer - TanStack Table's internals touch Date.now()
 * on first render, which Next otherwise flags as blocking a static
 * prerender (see "cacheComponents" in next.config.ts).
 */
function DataTableBody<TData, TValue>({
  table,
  columns,
  renderToolbar,
  enableGlobalFilter,
  searchPlaceholder,
  filterableColumns,
  customFilters,
  emptyMessage,
}: {
  table: TanstackTable<TData>
  columns: ColumnDef<TData, TValue>[]
  renderToolbar?: (table: TanstackTable<TData>) => React.ReactNode
  enableGlobalFilter?: boolean
  searchPlaceholder?: string
  filterableColumns?: DataTableFilterableColumn[]
  customFilters?: React.ReactNode
  emptyMessage: string
}) {
  return (
    <div className="flex flex-col gap-4">
      {renderToolbar ? (
        renderToolbar(table)
      ) : (
        <DataTableToolbar
          table={table}
          enableGlobalFilter={enableGlobalFilter}
          searchPlaceholder={searchPlaceholder}
          filterableColumns={filterableColumns}
          customFilters={customFilters}
        />
      )}

      <div className="overflow-hidden rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <DataTablePagination table={table} />
    </div>
  )
}
