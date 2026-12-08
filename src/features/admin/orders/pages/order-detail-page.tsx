import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'

import { FormError } from '@/components/form-error'
import { LineItemsTable } from '@/components/line-items-table'
import { TotalsSummary } from '@/components/totals-summary'
import { PageHeader } from '@/components/app-shell/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PermissionNotice } from '@/features/admin/auth/components/permission-notice'
import { useAdminPermissions } from '@/features/admin/auth/hooks/use-admin-permissions'
import { formatDate } from '@/lib/format-date'
import { formatMoney } from '@/lib/money'

import { listOrders } from '../api'
import { CustomerDetails } from '../components/customer-details'
import { DuplicateOrderButton } from '../components/duplicate-order-button'
import { FulfillmentPanel } from '../components/fulfillment-panel'
import { EditItemsButton } from '../components/items-editor-dialog'
import { EditOrderButton } from '../components/order-editor-dialog'
import { EditPricesButton } from '../components/prices-editor-dialog'
import { OrderNotesPanel } from '../components/order-notes-panel'
import { OrderStatusForm } from '../components/order-status-form'
import { OrderWizard } from '../components/order-wizard'
import { PaymentActions } from '../components/payment-actions'
import { RefundForm } from '../components/refund-form'
import { SendQuoteButton } from '../components/send-quote-button'
import { SendToCustomerButton } from '../components/send-to-customer-button'
import { ShippingMethodField } from '../components/shipping-method-field'
import { adminOrderKeys } from '../query-keys'
import {
  CHARGED_PAYMENT_STATUSES,
  REFUNDABLE_PAYMENT_STATUSES,
  canEditOrder,
  canEditPrices,
  canSendPaymentLink,
  orderCustomerLabel,
  type AdminOrder,
  type OrderPayment,
  type OrderRefund,
} from '../types'

// La API no tiene un GET por id: el detalle sale del listado (y de su cache).
export function OrderDetailPage() {
  const { id = '' } = useParams()
  const { can } = useAdminPermissions()
  const allowed = can('orders.view')
  const orders = useQuery({
    queryKey: adminOrderKeys.list(),
    queryFn: () => listOrders(),
    enabled: allowed,
  })

  if (!allowed) {
    return <PermissionNotice title="Order" message="You do not have permission to view orders." />
  }

  const back = { to: '/admin/orders', label: 'All orders' }

  if (orders.isPending) {
    return (
      <section>
        <PageHeader title="Order" back={back} />
        <p className="text-sm text-muted-foreground">Loading order…</p>
      </section>
    )
  }
  if (orders.error) {
    return (
      <section>
        <PageHeader title="Order" back={back} />
        <FormError error={orders.error} />
      </section>
    )
  }

  const order = orders.data.find((row) => row.id === id)
  if (!order) {
    return (
      <section>
        <PageHeader title="Order" back={back} />
        <p className="text-sm text-muted-foreground">Order not found.</p>
      </section>
    )
  }

  const canChangeStatus = can('orders.status')
  const canCancel = can('orders.cancel')
  const charged = CHARGED_PAYMENT_STATUSES.includes(order.paymentStatus)
  const canRefund =
    can('payments.refund') &&
    REFUNDABLE_PAYMENT_STATUSES.includes(order.paymentStatus) &&
    order.refundableAmount > 0

  return (
    <section className="space-y-6">
      <PageHeader
        title={`Order ${order.number}`}
        back={back}
        actions={
          <div className="flex items-start gap-2">
            {can('payments.take') && canSendPaymentLink(order) ? (
              <SendToCustomerButton orderId={order.id} email={order.customer?.email ?? ''} />
            ) : null}
            {/* Una orden editable se corrige con "Edit items"; copiar sirve para las
                que ya no se pueden editar (pagadas, canceladas o reembolsadas). */}
            {canChangeStatus && !canEditOrder(order) ? (
              <DuplicateOrderButton orderId={order.id} />
            ) : null}
            {order.quoteNumber && can('quotes.send') ? (
              <SendQuoteButton quoteNumber={order.quoteNumber} />
            ) : null}
            {/* La orden de compra copia las piezas y la dirección del cliente. */}
            {can('purchase_orders.manage') ? (
              <Button asChild variant="outline" size="sm">
                <Link to={`/admin/purchase-orders/new?order=${encodeURIComponent(order.id)}`}>
                  Create PO
                </Link>
              </Button>
            ) : null}
          </div>
        }
        meta={
          <>
            <Badge variant="outline">{order.status}</Badge>
            <Badge variant={order.paymentStatus === 'PAID' ? 'secondary' : 'outline'}>
              {order.paymentStatus}
            </Badge>
          </>
        }
        description={
          <>
            {orderCustomerLabel(order.customer)}
            {' · Placed '}
            {formatDate(order.createdAt)}
            {order.quoteNumber ? (
              <>
                {' · From quote '}
                {can('quotes.view') ? (
                  <Link
                    to={`/admin/quotes/${encodeURIComponent(order.quoteNumber)}`}
                    className="font-medium underline underline-offset-4"
                  >
                    {order.quoteNumber}
                  </Link>
                ) : (
                  order.quoteNumber
                )}
              </>
            ) : null}
          </>
        }
      />
      <OrderWizard
        steps={[
          {
            id: 'review',
            label: 'Review',
            content: (
              <div className="space-y-4">
                {canChangeStatus && canEditOrder(order) ? (
                  <div className="flex justify-end">
                    <EditOrderButton order={order} />
                  </div>
                ) : null}
                <div className="grid items-start gap-4 md:grid-cols-2">
                  <Section title="Customer">
                    <CustomerDetails customer={order.customer} />
                  </Section>
                  <Section title="Shipping & vehicle">
                    <div className="space-y-3 text-sm">
                      {canChangeStatus ? (
                        <ShippingMethodField
                          orderId={order.id}
                          method={order.shippingMethodCode}
                          currentLabel={
                            order.shippingMethodCode ? '' : order.shippingMethod
                          }
                        />
                      ) : (
                        <Detail label="Shipping method" value={order.shippingMethod} />
                      )}
                      <Detail label="Vehicle" value={vehicleLabel(order)} />
                    </div>
                  </Section>
                </div>
                <Section
                  title="Items"
                  action={
                    !canChangeStatus ? null : canEditOrder(order) ? (
                      <EditItemsButton order={order} canSearchCatalog={can('products.view')} />
                    ) : canEditPrices(order) ? (
                      <EditPricesButton order={order} />
                    ) : null
                  }
                >
                  <LineItemsTable items={order.items} />
                  <div className="ml-auto mt-4 max-w-xs">
                    <TotalsSummary totals={order.totals} />
                  </div>
                </Section>
              </div>
            ),
          },
          {
            id: 'payment',
            label: 'Payment',
            content: (
              <div className="space-y-6">
                <Section title="Payments">
                  <PaymentsTable payments={order.payments} />
                  <div className="mt-4">
                    {charged ? (
                      <p className="text-sm text-muted-foreground">This order is paid.</p>
                    ) : can('payments.take') ? (
                      <PaymentActions orderId={order.id} />
                    ) : null}
                  </div>
                </Section>
                {charged || order.refunds.length ? (
                  <Section title="Refunds">
                    <RefundsTable refunds={order.refunds} />
                    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                      <Detail label="Refunded" value={formatMoney(order.amountRefunded)} />
                      <Detail label="Refundable balance" value={formatMoney(order.refundableAmount)} />
                    </dl>
                    {canRefund ? (
                      <div className="mt-4">
                        <RefundForm orderId={order.id} refundableAmount={order.refundableAmount} />
                      </div>
                    ) : null}
                  </Section>
                ) : null}
              </div>
            ),
          },
          {
            id: 'fulfillment',
            label: 'Fulfillment',
            content: (
              <Section title="Fulfillment">
                <FulfillmentPanel order={order} canUpdate={canChangeStatus} />
              </Section>
            ),
          },
          {
            id: 'status',
            label: 'Status',
            content: (
              <Section title="Status">
                {canChangeStatus || canCancel ? (
                  <OrderStatusForm
                    orderId={order.id}
                    status={order.status}
                    canChange={canChangeStatus}
                    canCancel={canCancel}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    You do not have permission to change this order.
                  </p>
                )}
              </Section>
            ),
          },
        ]}
      />
      <Section title="Internal notes">
        <OrderNotesPanel
          orderId={order.id}
          notes={order.internalNotes}
          canAdd={canChangeStatus}
          canManage={can('order_notes.manage')}
        />
      </Section>
    </section>
  )
}

function vehicleLabel(order: AdminOrder): string {
  const { year, make, model, engine, vin } = order.vehicle
  const name = [year, make, model, engine].filter(Boolean).join(' ')
  return [name, vin ? `VIN ${vin}` : ''].filter(Boolean).join(' · ')
}

function PaymentsTable({ payments }: { payments: OrderPayment[] }) {
  if (!payments.length) {
    return <p className="text-sm text-muted-foreground">No payments yet.</p>
  }

  return (
    <div className="overflow-x-auto">
      <table aria-label="Payments" className="w-full text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            <th className="py-2 pr-4 font-medium">Date</th>
            <th className="py-2 pr-4 font-medium">Provider</th>
            <th className="py-2 pr-4 font-medium">Source</th>
            <th className="py-2 pr-4 font-medium">Status</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {payments.map((payment) => (
            <tr key={payment.id} className="border-b last:border-0">
              <td className="py-2 pr-4">{formatDate(payment.createdAt)}</td>
              <td className="py-2 pr-4">{payment.provider}</td>
              <td className="py-2 pr-4">{payment.source || 'Checkout'}</td>
              <td className="py-2 pr-4">{payment.status}</td>
              <td className="py-2 text-right">{formatMoney(payment.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function RefundsTable({ refunds }: { refunds: OrderRefund[] }) {
  if (!refunds.length) {
    return <p className="text-sm text-muted-foreground">No refunds yet.</p>
  }

  return (
    <div className="overflow-x-auto">
      <table aria-label="Refunds" className="w-full text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            <th className="py-2 pr-4 font-medium">Date</th>
            <th className="py-2 pr-4 font-medium">By</th>
            <th className="py-2 pr-4 font-medium">Reason</th>
            <th className="py-2 pr-4 font-medium">Status</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {refunds.map((refund) => (
            <tr key={refund.id} className="border-b last:border-0">
              <td className="py-2 pr-4">{formatDate(refund.createdAt)}</td>
              <td className="py-2 pr-4">
                {refund.createdBy === 'authorize_net' ? 'Authorize.net' : refund.createdBy}
              </td>
              <td className="py-2 pr-4">{refund.reason || '—'}</td>
              <td className="py-2 pr-4">{refund.status}</td>
              <td className="py-2 text-right">{formatMoney(refund.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-lg border border-foreground/15 bg-background p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value || '—'}</dd>
    </div>
  )
}
