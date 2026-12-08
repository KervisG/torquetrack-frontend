import { useQuery } from '@tanstack/react-query'
import { ClipboardList } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { EmptyState } from '@/components/empty-state'
import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form-field'
import { ListPagination, usePagedRows } from '@/components/list-pagination'
import { PageHeader } from '@/components/app-shell/page-header'
import { STACKED_TABLE } from '@/components/stacked-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PermissionNotice } from '@/features/admin/auth/components/permission-notice'
import { useAdminPermissions } from '@/features/admin/auth/hooks/use-admin-permissions'
import { formatDate } from '@/lib/format-date'
import { cn } from '@/lib/utils'

import { listPurchaseOrders } from '../api'
import { purchaseOrderKeys } from '../query-keys'
import { PURCHASE_ORDER_STATUSES, STATUS_LABELS, type PurchaseOrder } from '../types'

const STATUS_TABS = [
  { value: 'ALL', label: 'All' },
  ...PURCHASE_ORDER_STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
]

// El listado llega completo y se filtra en el cliente, como Quotes.
function matches(po: PurchaseOrder, search: string, status: string): boolean {
  if (status !== 'ALL' && po.status !== status) return false
  const needle = search.trim().toLowerCase()
  if (!needle) return true
  return [
    po.number,
    po.supplierName,
    po.supplierEmail,
    po.orderNumber ?? '',
    po.trackingNumber ?? '',
    ...po.items.flatMap((item) => [item.partNumber, item.title]),
  ]
    .filter(Boolean)
    .some((value) => value.toLowerCase().includes(needle))
}

export function PurchaseOrdersPage() {
  const { can } = useAdminPermissions()
  const allowed = can('purchase_orders.view')
  const [params, setParams] = useSearchParams()
  const status = params.get('status')?.toUpperCase() || 'ALL'
  const [search, setSearch] = useState('')
  const purchaseOrders = useQuery({
    queryKey: purchaseOrderKeys.list(),
    queryFn: listPurchaseOrders,
    enabled: allowed,
  })

  const all = purchaseOrders.data ?? []
  const rows = all.filter((po) => matches(po, search, status))
  const paged = usePagedRows(rows, `${search}|${status}`)

  if (!allowed) {
    return (
      <PermissionNotice
        title="Purchase orders"
        message="You do not have permission to view purchase orders."
      />
    )
  }

  const newButton = can('purchase_orders.manage') ? (
    <Button asChild>
      <Link to="/admin/purchase-orders/new">New purchase order</Link>
    </Button>
  ) : null

  return (
    <section className="space-y-6">
      <PageHeader
        title="Purchase orders"
        description="Orders sent to suppliers, newest first."
        actions={newButton}
      />
      <div role="tablist" aria-label="Status" className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <Button
            key={tab.value}
            type="button"
            role="tab"
            size="sm"
            variant={status === tab.value ? 'default' : 'ghost'}
            aria-selected={status === tab.value}
            onClick={() => setParams(tab.value === 'ALL' ? {} : { status: tab.value }, { replace: true })}
          >
            {tab.label}
          </Button>
        ))}
      </div>
      <FormField
        id="po-search"
        label="Search purchase orders"
        placeholder="Number, supplier, order, part or tracking"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {purchaseOrders.isPending ? (
        <p className="text-sm text-muted-foreground">Loading purchase orders…</p>
      ) : purchaseOrders.error ? (
        <FormError error={purchaseOrders.error} />
      ) : !all.length ? (
        <EmptyState
          icon={ClipboardList}
          title="No purchase orders yet"
          description="Purchase orders you send to suppliers appear here."
          action={newButton}
        />
      ) : (
        <>
          <PurchaseOrdersTable purchaseOrders={paged.items} />
          <ListPagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onPage={paged.setPage}
          />
        </>
      )}
    </section>
  )
}

function PurchaseOrdersTable({ purchaseOrders }: { purchaseOrders: PurchaseOrder[] }) {
  if (!purchaseOrders.length) {
    return <p className="text-sm text-muted-foreground">No purchase orders found.</p>
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-foreground/15 bg-background">
      <table aria-label="Purchase orders" className={cn('w-full text-left text-sm', STACKED_TABLE)}>
        <thead className="border-b text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Number</th>
            <th className="px-4 py-3 font-medium">Supplier</th>
            <th className="px-4 py-3 font-medium">Ship to</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium">Order</th>
            <th className="px-4 py-3 font-medium">Created</th>
          </tr>
        </thead>
        <tbody>
          {purchaseOrders.map((po) => (
            <tr key={po.id} className="group relative border-b border-border/60 last:border-0 hover:bg-muted/50">
              <td data-label="Number" className="px-4 py-4">
                <Link
                  to={`/admin/purchase-orders/${encodeURIComponent(po.id)}`}
                  className="font-medium after:absolute after:inset-0 after:content-[''] group-hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {po.number}
                </Link>
              </td>
              <td data-label="Supplier" className="px-4 py-4">{po.supplierName}</td>
              <td data-label="Ship to" className="px-4 py-4">
                {po.shipToType === 'CUSTOMER' ? po.shipTo.name || 'Customer' : 'Warehouse'}
              </td>
              <td data-label="Status" className="px-4 py-4">
                <Badge variant={po.status === 'SENT' ? 'secondary' : 'outline'}>
                  {STATUS_LABELS[po.status]}
                </Badge>
              </td>
              <td data-label="Order" className="px-4 py-4">{po.orderNumber ?? '—'}</td>
              <td data-label="Created" className="px-4 py-4">{formatDate(new Date(po.createdAt))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
