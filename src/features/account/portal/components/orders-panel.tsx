import { useQuery } from '@tanstack/react-query'

import { FormError } from '@/components/form-error'
import { carrierLabel, fulfillmentLabel } from '@/lib/fulfillment'

import { listAccountOrders } from '../api'
import { accountKeys } from '../query-keys'
import type { AccountOrder } from '../types'
import { DocumentsTable } from './documents-table'

export function OrdersPanel() {
  const orders = useQuery({ queryKey: accountKeys.orders(), queryFn: listAccountOrders })

  if (orders.isPending) return <p className="text-sm text-muted-foreground">Loading orders…</p>
  if (orders.error) return <FormError error={orders.error} />

  return (
    <DocumentsTable
      label="Orders"
      numberLabel="Order"
      extraLabel="Payment"
      shipmentLabel="Shipping"
      emptyMessage="No orders yet."
      rows={orders.data.map((order) => ({
        id: order.id,
        number: order.number,
        status: order.status,
        createdAt: order.createdAt,
        total: order.totals.total,
        extra: order.paymentStatus,
        shipment: <Shipment order={order} />,
      }))}
    />
  )
}

// Un renglón por paquete. El enlace de seguimiento viene armado del backend;
// un transportista sin página pública (`OTHER`) muestra solo el número de guía.
function Shipment({ order }: { order: AccountOrder }) {
  const label = fulfillmentLabel(order.fulfillmentStatus)
  if (order.shipments.length === 0) return <span>{label}</span>

  return (
    <span className="block">
      <span className="block">{label}</span>
      {order.shipments.map((shipment) => (
        <span key={shipment.id} className="block text-xs text-muted-foreground">
          {carrierLabel(shipment.carrier)}{' '}
          {shipment.trackingUrl ? (
            <a
              href={shipment.trackingUrl}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
            >
              Track {shipment.trackingNumber}
            </a>
          ) : (
            shipment.trackingNumber
          )}
        </span>
      ))}
    </span>
  )
}
