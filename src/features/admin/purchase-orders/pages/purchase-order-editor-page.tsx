import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { FormError } from '@/components/form-error'
import { PageHeader } from '@/components/app-shell/page-header'
import { PermissionNotice } from '@/features/admin/auth/components/permission-notice'
import { useAdminPermissions } from '@/features/admin/auth/hooks/use-admin-permissions'
import { listOrders } from '@/features/admin/orders/api'
import { adminOrderKeys } from '@/features/admin/orders/query-keys'
import type { AdminOrder } from '@/features/admin/orders/types'
import type { PurchaseOrderValues } from '@/lib/validators/purchase-order'

import {
  createPurchaseOrder,
  getPurchaseOrder,
  getPurchaseOrderSuggestions,
  updatePurchaseOrder,
} from '../api'
import { EMPTY_ADDRESS, PurchaseOrderForm } from '../components/purchase-order-form'
import { purchaseOrderKeys } from '../query-keys'
import type { PurchaseOrder, PurchaseOrderAddress, PurchaseOrderSuggestions } from '../types'

// Un pedido de cotización guarda la dirección en `shippingAddress`; uno del
// checkout, en el cliente. Igual que `ship_to_line` del backend.
function orderAddress(order: AdminOrder): PurchaseOrderAddress {
  const { customer, shippingAddress } = order
  const source = shippingAddress?.address1 ? { ...customer, ...shippingAddress } : customer
  return {
    ...EMPTY_ADDRESS,
    name: customer.name,
    company: customer.company,
    address1: source.address1,
    address2: shippingAddress?.address1 ? '' : customer.address2,
    city: source.city,
    state: source.state,
    zip: source.zip,
    phone: customer.phone,
    email: customer.email,
  }
}

function valuesFrom(po: PurchaseOrder): PurchaseOrderValues {
  return {
    supplierName: po.supplierName,
    supplierEmail: po.supplierEmail,
    supplierPhone: po.supplierPhone,
    shipToType: po.shipToType,
    shipTo: { ...EMPTY_ADDRESS, ...po.shipTo },
    orderId: po.orderId,
    notes: po.notes,
    items: po.items,
  }
}

// Desde un pedido se copian las piezas y la dirección del cliente.
function newValues(order: AdminOrder | undefined, suggestions?: PurchaseOrderSuggestions): PurchaseOrderValues {
  if (order) {
    return {
      supplierName: '',
      supplierEmail: '',
      supplierPhone: '',
      shipToType: 'CUSTOMER',
      shipTo: orderAddress(order),
      orderId: order.id,
      notes: '',
      items: order.items.map((item) => ({
        partNumber: item.partNumber,
        title: item.title || item.partNumber,
        quantity: item.quantity,
      })),
    }
  }
  return {
    supplierName: '',
    supplierEmail: '',
    supplierPhone: '',
    shipToType: 'WAREHOUSE',
    shipTo: { ...EMPTY_ADDRESS, ...(suggestions?.warehouseAddress ?? {}) },
    orderId: null,
    notes: '',
    items: [{ partNumber: '', title: '', quantity: 1 }],
  }
}

export function PurchaseOrderEditorPage() {
  const { id } = useParams<{ id: string }>()
  const [params] = useSearchParams()
  const orderId = params.get('order')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { can } = useAdminPermissions()
  const allowed = can('purchase_orders.manage')

  const existing = useQuery({
    queryKey: purchaseOrderKeys.detail(id ?? ''),
    queryFn: () => getPurchaseOrder(id ?? ''),
    enabled: allowed && Boolean(id),
  })
  const suggestions = useQuery({
    queryKey: purchaseOrderKeys.suggestions(),
    queryFn: getPurchaseOrderSuggestions,
    enabled: allowed,
  })
  const orders = useQuery({
    queryKey: adminOrderKeys.list(),
    queryFn: () => listOrders(),
    enabled: allowed && Boolean(orderId) && can('orders.view'),
  })

  const save = useMutation({
    mutationFn: (values: PurchaseOrderValues) =>
      id ? updatePurchaseOrder(id, values) : createPurchaseOrder(values),
    onSuccess: async (po) => {
      await queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.all })
      navigate(`/admin/purchase-orders/${encodeURIComponent(po.id)}`)
    },
  })

  if (!allowed) {
    return (
      <PermissionNotice
        title="Purchase order"
        message="You do not have permission to manage purchase orders."
      />
    )
  }

  const back = id
    ? { to: `/admin/purchase-orders/${encodeURIComponent(id)}`, label: 'Purchase order' }
    : { to: '/admin/purchase-orders', label: 'All purchase orders' }
  const title = id ? `Edit ${existing.data?.number ?? 'purchase order'}` : 'New purchase order'
  const loading =
    suggestions.isPending || (id ? existing.isPending : Boolean(orderId) && orders.isPending)
  const loadError = existing.error ?? (orderId ? orders.error : null)
  const order = orderId ? orders.data?.find((row) => row.id === orderId) : undefined

  return (
    <section className="max-w-4xl">
      <PageHeader
        title={title}
        back={back}
        description={order ? `Parts and ship-to copied from order ${order.number}.` : undefined}
      />
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : loadError ? (
        <FormError error={loadError} />
      ) : (
        <PurchaseOrderForm
          defaultValues={existing.data ? valuesFrom(existing.data) : newValues(order, suggestions.data)}
          suggestions={suggestions.data}
          customerAddress={order ? orderAddress(order) : undefined}
          submitting={save.isPending}
          error={save.error}
          submitLabel={id ? 'Save purchase order' : 'Create purchase order'}
          onSubmit={(values) => save.mutate(values)}
          onCancel={() => navigate(back.to)}
        />
      )}
    </section>
  )
}
