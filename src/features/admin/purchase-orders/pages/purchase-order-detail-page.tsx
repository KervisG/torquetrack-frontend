import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/app-shell/page-header'
import { SelectField } from '@/components/select-field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PermissionNotice } from '@/features/admin/auth/components/permission-notice'
import { useAdminPermissions } from '@/features/admin/auth/hooks/use-admin-permissions'
import { formatDate } from '@/lib/format-date'
import { CARRIERS, carrierLabel } from '@/lib/fulfillment'
import { trackingSchema, type TrackingValues } from '@/lib/validators/purchase-order'

import {
  changePurchaseOrderStatus,
  deletePurchaseOrder,
  getPurchaseOrder,
  purchaseOrderPdfUrl,
  sendPurchaseOrder,
  updatePurchaseOrderTracking,
} from '../api'
import { purchaseOrderKeys } from '../query-keys'
import { STATUS_LABELS, addressLine, canEditPurchaseOrder, type PurchaseOrder } from '../types'

export function PurchaseOrderDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const { can } = useAdminPermissions()
  const allowed = can('purchase_orders.view')
  const po = useQuery({
    queryKey: purchaseOrderKeys.detail(id),
    queryFn: () => getPurchaseOrder(id),
    enabled: allowed,
  })

  if (!allowed) {
    return (
      <PermissionNotice
        title="Purchase order"
        message="You do not have permission to view purchase orders."
      />
    )
  }

  const back = { to: '/admin/purchase-orders', label: 'All purchase orders' }
  if (po.isPending) {
    return (
      <section>
        <PageHeader title="Purchase order" back={back} />
        <p className="text-sm text-muted-foreground">Loading purchase order…</p>
      </section>
    )
  }
  if (po.error) {
    return (
      <section>
        <PageHeader title="Purchase order" back={back} />
        <FormError error={po.error} />
      </section>
    )
  }

  return <PurchaseOrderDetail po={po.data} canManage={can('purchase_orders.manage')} canViewOrders={can('orders.view')} />
}

function PurchaseOrderDetail({
  po,
  canManage,
  canViewOrders,
}: {
  po: PurchaseOrder
  canManage: boolean
  canViewOrders: boolean
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  // Resultado de "Save & send" en el editor, si se llegó desde ahí.
  const sendResult = (useLocation().state as { sendResult?: { ok: boolean; error?: unknown } } | null)
    ?.sendResult
  const refresh = () => queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.all })
  const send = useMutation({ mutationFn: () => sendPurchaseOrder(po.id), onSuccess: refresh })
  const status = useMutation({
    mutationFn: (next: 'RECEIVED' | 'CANCELLED') => changePurchaseOrderStatus(po.id, next),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: () => deletePurchaseOrder(po.id),
    onSuccess: async () => {
      await refresh()
      navigate('/admin/purchase-orders')
    },
  })
  const busy = send.isPending || status.isPending || remove.isPending
  const error = send.error ?? status.error ?? remove.error

  const open = canEditPurchaseOrder(po)
  const shipTo = po.shipTo

  return (
    <section className="max-w-4xl space-y-6">
      <PageHeader
        title={`Purchase order ${po.number}`}
        back={{ to: '/admin/purchase-orders', label: 'All purchase orders' }}
        meta={<Badge variant="outline">{STATUS_LABELS[po.status]}</Badge>}
        description={
          <>
            {po.supplierName}
            {' · Created '}
            {formatDate(new Date(po.createdAt))}
            {po.orderNumber ? (
              <>
                {' · For order '}
                {canViewOrders && po.orderId ? (
                  <Link
                    to={`/admin/orders/${encodeURIComponent(po.orderId)}`}
                    className="font-medium underline underline-offset-4"
                  >
                    {po.orderNumber}
                  </Link>
                ) : (
                  po.orderNumber
                )}
              </>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        {canManage && open ? (
          <Button asChild variant="outline" size="sm">
            <Link to={`/admin/purchase-orders/${encodeURIComponent(po.id)}/edit`}>Edit</Link>
          </Button>
        ) : null}
        {canManage && open ? (
          <Button
            type="button"
            size="sm"
            disabled={busy || !po.supplierEmail}
            title={po.supplierEmail ? `Email the PDF to ${po.supplierEmail}` : 'Add the supplier email first'}
            onClick={() => send.mutate()}
          >
            {send.isPending ? 'Sending…' : po.status === 'SENT' ? 'Resend to supplier' : 'Send to supplier'}
          </Button>
        ) : null}
        <Button asChild variant="outline" size="sm">
          <a href={purchaseOrderPdfUrl(po.id)}>Download PDF</a>
        </Button>
        {canManage && po.status === 'SENT' ? (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => status.mutate('RECEIVED')}>
            Mark received
          </Button>
        ) : null}
        {canManage && open ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Cancel purchase order ${po.number}?`)) status.mutate('CANCELLED')
            }}
          >
            Cancel PO
          </Button>
        ) : null}
        {canManage && po.status === 'DRAFT' ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Delete purchase order ${po.number}?`)) remove.mutate()
            }}
          >
            Delete
          </Button>
        ) : null}
      </div>
      {send.isSuccess || (sendResult?.ok && !send.error) ? (
        <p role="status" className="text-sm">
          Purchase order emailed to {po.supplierEmail}.
        </p>
      ) : null}
      {sendResult && !sendResult.ok && !send.isSuccess ? (
        <div className="text-sm text-destructive">
          <p role="alert">The purchase order was saved but not emailed. Use Send to supplier to try again.</p>
          <FormError error={sendResult.error} />
        </div>
      ) : null}
      <FormError error={error} />

      <dl className="grid gap-4 rounded-lg border p-4 text-sm sm:grid-cols-2">
        <Detail label="Supplier">
          {po.supplierName}
          {po.supplierEmail ? <><br />{po.supplierEmail}</> : null}
          {po.supplierPhone ? <><br />{po.supplierPhone}</> : null}
        </Detail>
        <Detail label={po.shipToType === 'CUSTOMER' ? 'Ship to customer (drop ship)' : 'Ship to warehouse'}>
          {[shipTo.name, shipTo.company].filter(Boolean).join(' · ')}
          {shipTo.name || shipTo.company ? <br /> : null}
          {addressLine(shipTo)}
          {shipTo.email ? <><br />{shipTo.email}</> : null}
        </Detail>
        {po.sentAt ? <Detail label="Sent">{formatDate(new Date(po.sentAt))}</Detail> : null}
        {po.notes ? <Detail label="Notes">{po.notes}</Detail> : null}
      </dl>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Parts</h2>
        <table aria-label="Parts" className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 font-medium">Part number</th>
              <th className="py-2 font-medium">Description</th>
              <th className="py-2 text-right font-medium">Qty</th>
            </tr>
          </thead>
          <tbody>
            {po.items.map((item, index) => (
              <tr key={index} className="border-b last:border-0">
                <td className="py-2">{item.partNumber || '—'}</td>
                <td className="py-2">{item.title}</td>
                <td className="py-2 text-right tabular-nums">{item.quantity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <TrackingSection po={po} canManage={canManage} />
    </section>
  )
}

function TrackingSection({ po, canManage }: { po: PurchaseOrder; canManage: boolean }) {
  const queryClient = useQueryClient()
  const [notified, setNotified] = useState(false)
  const form = useForm<TrackingValues>({
    resolver: zodResolver(trackingSchema),
    defaultValues: { carrier: po.carrier ?? '', trackingNumber: po.trackingNumber ?? '' },
  })
  const save = useMutation({
    mutationFn: (values: TrackingValues) => updatePurchaseOrderTracking(po.id, values),
    onSuccess: async (result) => {
      setNotified(result.customerNotified)
      await queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.all })
    },
  })
  const trackable = po.status === 'SENT' || po.status === 'RECEIVED'
  const { errors } = form.formState

  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">Supplier shipment</h2>
      {po.trackingNumber ? (
        <p className="text-sm">
          {carrierLabel(po.carrier ?? '')} · {po.trackingNumber}
          {po.trackingUrl ? (
            <>
              {' · '}
              <a href={po.trackingUrl} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-4">
                Track package
              </a>
            </>
          ) : null}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {trackable ? 'No tracking yet.' : 'Add tracking once the purchase order is sent.'}
        </p>
      )}
      {canManage && trackable ? (
        <form
          aria-label="Tracking"
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          noValidate
          onSubmit={form.handleSubmit((values) => save.mutate(values))}
        >
          <div className="sm:w-40">
            <SelectField
              id="po-carrier"
              label="Carrier"
              options={[{ value: '', label: 'Choose…' }, ...CARRIERS]}
              error={errors.carrier?.message}
              {...form.register('carrier')}
            />
          </div>
          <div className="flex-1">
            <FormField
              id="po-tracking"
              label="Tracking number"
              error={errors.trackingNumber?.message}
              {...form.register('trackingNumber')}
            />
          </div>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save tracking'}
          </Button>
        </form>
      ) : null}
      {po.shipToType === 'CUSTOMER' && canManage && trackable ? (
        <p className="text-xs text-muted-foreground">
          {po.shipTo.email
            ? `Saving new tracking emails the customer at ${po.shipTo.email}.`
            : 'This purchase order has no customer email, so the customer is not notified.'}
        </p>
      ) : null}
      {save.isSuccess ? (
        <p role="status" className="text-sm">
          Tracking saved{notified ? ' and the customer was emailed' : ''}.
        </p>
      ) : null}
      <FormError error={save.error} />
    </section>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  )
}
