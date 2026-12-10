import type { LineItem } from '@/components/line-items-table'
import type { DocumentTotals } from '@/features/account/portal/types'
import { apiRequest } from '@/lib/api-client'
import {
  toFulfillmentStatus,
  toShipments,
  type Carrier,
  type RawShipment,
} from '@/lib/fulfillment'
import type { AdminOrderEditValues, OrderPricesValues } from '@/lib/validators/admin-order'

import {
  shippingMethodLabel,
  type AdminOrder,
  type OrderCustomer,
  type OrderNote,
  type OrderRefund,
  type ShippingMethod,
} from './types'

type RawRecord = Record<string, unknown>

type RawOrder = {
  id: string
  number: string
  status: string
  paymentStatus: string
  createdAt: string
  customer?: RawRecord | null
  items?: RawRecord[]
  totals?: DocumentTotals
  shipping?: unknown
  vehicle?: RawRecord
  shippingAddress?: RawRecord | null
  taxSource?: string
  cardType?: string | null
  quoteNumber?: string
  payments?: Array<{
    id: string
    provider: string
    status: string
    amount: number
    source?: string
    createdAt: string
  }>
  refunds?: RawRefund[]
  amountRefunded?: number
  refundableAmount?: number
  fulfillmentStatus?: string
  shipments?: RawShipment[]
  shippedAt?: string | null
  deliveredAt?: string | null
  internalNotes?: RawOrderNote[]
}

type RawOrderNote = Omit<OrderNote, 'at' | 'editedAt'> & { at: string; editedAt?: string }

function toOrderNote(row: RawOrderNote): OrderNote {
  const { editedAt, ...note } = row
  return { ...note, at: new Date(row.at), ...(editedAt ? { editedAt: new Date(editedAt) } : {}) }
}

type RawRefund = Omit<OrderRefund, 'createdAt'> & { createdAt: string }

function toRefund(row: RawRefund): OrderRefund {
  return { ...row, createdAt: new Date(row.createdAt) }
}

function optionalDate(value: string | null | undefined): Date | null {
  return value ? new Date(value) : null
}

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

function num(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

// El backend devuelve la misma forma de línea en pedidos y cotizaciones.
function toLineItem(item: RawRecord): LineItem {
  return {
    productId: text(item.productId) || undefined,
    title: text(item.title),
    partNumber: text(item.partNumber),
    quantity: num(item.quantity ?? 1),
    unitPrice: num(item.unitPrice),
    coreCharge: num(item.coreCharge),
  }
}

function toCustomer(raw: RawRecord | null | undefined): OrderCustomer {
  const customer = raw ?? {}
  return {
    name: text(customer.name),
    company: text(customer.company),
    email: text(customer.email),
    phone: text(customer.phone),
    address1: text(customer.address1),
    address2: text(customer.address2),
    city: text(customer.city),
    state: text(customer.state),
    zip: text(customer.zip),
  }
}

function shippingMethod(shipping: unknown): { code: string; label: string } {
  if (!shipping || typeof shipping !== 'object') return { code: '', label: '' }
  const record = shipping as RawRecord
  const code = text(record.method)
  const known = shippingMethodLabel(code)
  if (known) return { code, label: known }
  return {
    code: '',
    label: [text(record.carrier), text(record.service)].filter(Boolean).join(' · '),
  }
}

function toOrder(row: RawOrder): AdminOrder {
  const vehicle = row.vehicle ?? {}
  const method = shippingMethod(row.shipping)
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    paymentStatus: row.paymentStatus,
    createdAt: new Date(row.createdAt),
    customer: toCustomer(row.customer),
    items: (row.items ?? []).map(toLineItem),
    totals: row.totals ?? {},
    shippingMethod: method.label,
    shippingMethodCode: method.code,
    vehicle: {
      vin: text(vehicle.vin),
      year: text(vehicle.year),
      make: text(vehicle.make),
      model: text(vehicle.model),
      engine: text(vehicle.engine),
    },
    shippingAddress: {
      address1: text(row.shippingAddress?.address1),
      city: text(row.shippingAddress?.city),
      state: text(row.shippingAddress?.state),
      zip: text(row.shippingAddress?.zip),
    },
    taxSource: text(row.taxSource),
    cardType: row.cardType === 'CREDIT' || row.cardType === 'DEBIT' ? row.cardType : '',
    quoteNumber: text(row.quoteNumber),
    payments: (row.payments ?? []).map((payment) => ({
      ...payment,
      source: payment.source ?? '',
      createdAt: new Date(payment.createdAt),
    })),
    refunds: (row.refunds ?? []).map(toRefund),
    amountRefunded: num(row.amountRefunded),
    refundableAmount: num(row.refundableAmount),
    fulfillmentStatus: toFulfillmentStatus(row.fulfillmentStatus),
    shipments: toShipments(row.shipments),
    shippedAt: optionalDate(row.shippedAt),
    deliveredAt: optionalDate(row.deliveredAt),
    internalNotes: (row.internalNotes ?? []).map(toOrderNote),
  }
}

// `today` lo resuelve la API en la zona de la tienda (`STORE_TIME_ZONE`), el
// mismo día de "Sales today"; el navegador no calcula la fecha.
type OrderDateFilter = 'today'

export async function listOrders(date?: OrderDateFilter): Promise<AdminOrder[]> {
  const rows = await apiRequest<RawOrder[]>(date ? `/admin/orders?date=${date}` : '/admin/orders')
  return rows.map(toOrder)
}

export function updateShippingMethod(
  id: string,
  shippingMethod: ShippingMethod,
): Promise<{ ok: true; shippingMethod: ShippingMethod }> {
  return apiRequest(`/admin/orders/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ shippingMethod }),
  })
}

// Processing: solo precios y números de parte. El impuesto queda fijo, el 3%
// de crédito se recalcula y los links de pago abiertos se cancelan.
export function editOrderPrices(
  id: string,
  values: OrderPricesValues,
): Promise<{ ok: true; totals: DocumentTotals }> {
  return apiRequest(`/admin/orders/${encodeURIComponent(id)}/prices`, {
    method: 'PUT',
    body: JSON.stringify(values),
  })
}

// El backend reprecia las líneas, recalcula el impuesto y cancela los links
// de pago abiertos: un `PENDING_PAYMENT` vuelve a `OPEN`.
export function editOrderContents(
  id: string,
  values: AdminOrderEditValues,
): Promise<{ ok: true; status: string; totals: DocumentTotals }> {
  const { address2, ...shippingAddress } = values.shippingAddress
  return apiRequest(`/admin/orders/${encodeURIComponent(id)}/contents`, {
    method: 'PUT',
    body: JSON.stringify({
      customer: { ...values.customer, ...shippingAddress, address2 },
      vehicle: values.vehicle,
      items: values.items,
      shippingAddress,
      // Sin elegir no se manda: el backend conserva la guardada.
      ...(values.cardType ? { cardType: values.cardType } : {}),
    }),
  })
}

export function updateOrderStatus(id: string, status: string): Promise<{ ok: true; status: string }> {
  return apiRequest<{ ok: true; status: string }>(`/admin/orders/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

// `emailed: false` cuando el pedido no tiene email o el correo no está
// configurado: el panel muestra el enlace para compartirlo a mano.
export function createPaymentLink(id: string): Promise<{ ok: true; url: string; emailed: boolean }> {
  return apiRequest<{ ok: true; url: string; emailed: boolean }>(
    `/admin/orders/${encodeURIComponent(id)}/payment-link`,
    { method: 'POST' },
  )
}

// Crea un pedido nuevo (otro número, sin cobrar) con el contenido del original.
export function duplicateOrder(id: string): Promise<{ ok: true; order: { id: string; number: string } }> {
  return apiRequest<{ ok: true; order: { id: string; number: string } }>(
    `/admin/orders/${encodeURIComponent(id)}/duplicate`,
    { method: 'POST' },
  )
}

export function takePayment(id: string): Promise<{ ok: true; url: string }> {
  return apiRequest<{ ok: true; url: string }>(
    `/admin/orders/${encodeURIComponent(id)}/take-payment`,
    { method: 'POST' },
  )
}

// Sin `amount` el backend reembolsa el saldo completo.
export async function refundOrder(
  id: string,
  body: { amount?: number; reason?: string },
): Promise<OrderRefund> {
  const row = await apiRequest<RawRefund>(`/admin/orders/${encodeURIComponent(id)}/refunds`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
  return toRefund(row)
}

export type FulfillmentUpdate =
  | { status: 'PREPARING' | 'DELIVERED' }
  | { status: 'SHIPPED'; carrier: Carrier; trackingNumber: string }

// Enviar `SHIPPED` otra vez suma otro paquete con su propio transportista y
// avisa al cliente; el backend guarda la fecha del primer despacho.
export function updateFulfillment(
  id: string,
  body: FulfillmentUpdate,
): Promise<{ fulfillmentStatus: string }> {
  return apiRequest<{ fulfillmentStatus: string }>(
    `/admin/orders/${encodeURIComponent(id)}/fulfillment`,
    { method: 'POST', body: JSON.stringify(body) },
  )
}

// Quita una guía mal cargada. El backend solo lo permite estando `SHIPPED` y
// nunca con la última: para corregir se suma la buena y se quita la mala.
export function removeShipment(orderId: string, shipmentId: number): Promise<unknown> {
  return apiRequest(
    `/admin/orders/${encodeURIComponent(orderId)}/fulfillment/shipments/${shipmentId}`,
    { method: 'DELETE' },
  )
}

// Las notas son de solo agregar: el backend guarda autor y fecha.
export async function addOrderNote(id: string, body: string): Promise<OrderNote> {
  const { note } = await apiRequest<{ note: RawOrderNote }>(
    `/admin/orders/${encodeURIComponent(id)}/notes`,
    { method: 'POST', body: JSON.stringify({ body }) },
  )
  return toOrderNote(note)
}

function noteUrl(orderId: string, noteId: string): string {
  return `/admin/orders/${encodeURIComponent(orderId)}/notes/${encodeURIComponent(noteId)}`
}

// Editar y borrar exigen `order_notes.manage`; la bitácora guarda el texto anterior.
export async function editOrderNote(orderId: string, noteId: string, body: string): Promise<OrderNote> {
  const { note } = await apiRequest<{ note: RawOrderNote }>(noteUrl(orderId, noteId), {
    method: 'PATCH',
    body: JSON.stringify({ body }),
  })
  return toOrderNote(note)
}

export function deleteOrderNote(orderId: string, noteId: string): Promise<{ ok: true }> {
  return apiRequest(noteUrl(orderId, noteId), { method: 'DELETE' })
}
