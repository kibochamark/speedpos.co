"use client"

import * as React from "react"
import { Copy } from "lucide-react"
import { toast } from "sonner"
import type { ColumnDef } from "@tanstack/react-table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/data-table/data-table"
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header"
import {
  createActionsColumn,
  deleteAction,
  editAction,
  viewAction,
} from "@/components/data-table/data-table-row-actions"

interface Product {
  id: string
  name: string
  sku: string
  category: string
  sellingPrice: number
  isActive: boolean
}

const PRODUCTS: Product[] = [
  { id: "1", name: "USB-C Cable 1m", sku: "CBL-USB-C-1M", category: "Accessories", sellingPrice: 500, isActive: true },
  { id: "2", name: "Oraimo Watch", sku: "WATCH-ORA-01", category: "Wearables", sellingPrice: 3000, isActive: true },
  { id: "3", name: "Screen Protector", sku: "SVC-SCREEN-01", category: "Services", sellingPrice: 200, isActive: true },
  { id: "4", name: "Phone Case (scuffed)", sku: "CASE-SCUF-01", category: "Accessories", sellingPrice: 350, isActive: false },
  { id: "5", name: "Internet Access (1hr)", sku: "SVC-NET-1HR", category: "Services", sellingPrice: 10, isActive: true },
]

const columns: ColumnDef<Product>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Product" />,
  },
  {
    accessorKey: "sku",
    header: ({ column }) => <DataTableColumnHeader column={column} title="SKU" />,
  },
  {
    accessorKey: "category",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Category" />,
    filterFn: (row, id, value: string[]) => value.includes(row.getValue(id)),
  },
  {
    accessorKey: "sellingPrice",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Price" />,
    cell: ({ row }) => `KES ${row.getValue<number>("sellingPrice")}`,
  },
  {
    accessorKey: "isActive",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) =>
      row.getValue("isActive") ? (
        <Badge variant="outline" className="bg-success/10 text-success border-transparent">
          Active
        </Badge>
      ) : (
        <Badge variant="destructive">Inactive</Badge>
      ),
  },
  createActionsColumn<Product>((product) => [
    viewAction((p) => alert(`View ${p.name}`)),
    editAction((p) => alert(`Edit ${p.name}`)),
    { label: "Duplicate", icon: Copy, onSelect: (p) => alert(`Duplicate ${p.name}`) },
    deleteAction((p) => alert(`Delete ${p.name}`), { disabled: () => !product.isActive }),
  ]),
]

/**
 * DataTable usage example - mock data only, no API wiring. Demonstrates the
 * three customization props: global search (built in), a "single" per-column
 * filter (category), and a custom filter passed in as a prop.
 */
export default function DataTableDemoPage() {
  const [activeOnly, setActiveOnly] = React.useState(false)
  const data = React.useMemo(
    () => (activeOnly ? PRODUCTS.filter((p) => p.isActive) : PRODUCTS),
    [activeOnly]
  )

  return (
    <div className="mx-auto max-w-4xl p-8">
      <h1 className="mb-6 text-display-sm">Products</h1>

      <div className="mb-6 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => toast.success("Sale completed", { description: "SALE-000001 for KES 1,300." })}>
          Success toast
        </Button>
        <Button size="sm" variant="outline" onClick={() => toast.error("Payment failed", { description: "M-Pesa reference was rejected." })}>
          Error toast
        </Button>
        <Button size="sm" variant="outline" onClick={() => toast.warning("Cart expiring soon", { description: "This cart will expire in 1 minute." })}>
          Warning toast
        </Button>
        <Button size="sm" variant="outline" onClick={() => toast.info("Day not yet closed", { description: "Yesterday's till still needs counting." })}>
          Info toast
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={data}
        searchPlaceholder="Search products..."
        filterableColumns={[
          {
            id: "category",
            title: "Category",
            options: [
              { label: "Accessories", value: "Accessories" },
              { label: "Wearables", value: "Wearables" },
              { label: "Services", value: "Services" },
            ],
          },
        ]}
        customFilters={
          <Button
            variant={activeOnly ? "default" : "outline"}
            size="sm"
            className="h-8"
            onClick={() => setActiveOnly((v) => !v)}
          >
            Active only
          </Button>
        }
      />
    </div>
  )
}
