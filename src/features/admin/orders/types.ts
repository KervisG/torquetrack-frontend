import type { LineItem } from '@/components/line-items-table'
import type { DocumentTotals } from '@/features/account/portal/types'
import type { FulfillmentStatus } from '@/lib/fulfillment'

// Estados que acepta `PATCH /api/admin/orders/<id>/`. `CANCELLED` exige
// `orders.cancel`; el resto, `orders.status`.
export const ORDER_STATUSES = [
  'OPEN',
  'PENDING_PAYMENT',
  'PROCESSING',
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
] as const

type OrderStatus = (typeof ORDER_STATUSES)[number]

// El cobro pasa `PENDING_PAYMENT` a `OPEN` solo. Un reembolso no cierra el
// pedido, y el envío no lo marca `COMPLETED`.
const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ['CANCELLED', 'REJECTED'],
  OPEN: ['PROCESSING', 'CANCELLED', 'REJECTED'],
  PROCESSING: ['COMPLETED', 'CANCELLED', 'REJECTED'],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
}

export function nextOrderStatuses(status: string): readonly OrderStatus[] {
  if (!(ORDER_STATUSES as readonly string[]).includes(status)) return []
  return ORDER_STATUS_TRANSITIONS[status as OrderStatus]
}

export type OrderCustomer = {
  name: string
  company: string
  email: string
  phone: string
  address1: string
  address2: string
  city: string
  state: string
  zip: string
}

export type OrderPayment = {
  id: string
  provider: string
  status: string
  amount: number
  source: string
  createdAt: Date
}

// Estados en los que la pasarela ya cobró: un reembolso no reabre el cobro.
export const CHARGED_PAYMENT_STATUSES = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED']
// Solo desde estos estados el backend acepta un reembolso nuevo.
export const REFUNDABLE_PAYMENT_STATUSES = ['PAID', 'PARTIALLY_REFUNDED']

export type OrderRefund = {
  id: string
  paymentId: string
  amount: number
  status: string
  reason: string
  createdBy: string
  createdAt: Date
}

// El checkout guarda transportista y servicio. Una cotización convertida en
// pedido no trae método: el panel elige uno de estos. Regular Ground no se cobra.
export const SHIPPING_METHODS = [
  { value: 'NEXT_DAY_AIR', label: 'Next Day Air' },
  { value: 'SECOND_DAY_AIR', label: '2nd Day Air' },
  { value: 'GROUND', label: 'Regular Ground (Free)' },
] as const

export type ShippingMethod = (typeof SHIPPING_METHODS)[number]['value']

const SHIPPING_METHOD_LABELS: Record<string, string> = Object.fromEntries(
  SHIPPING_METHODS.map((method) => [method.value, method.label]),
)

export function shippingMethodLabel(code: string): string {
  return SHIPPING_METHOD_LABELS[code] ?? ''
}

// Nota interna del pedido: solo la ve el staff. `by` es el email de quien la
// escribió.
export type OrderNote = {
  id: string
  body: string
  by: string
  at: Date
  // Solo si un Admin la corrigió; autor y fecha originales no cambian.
  editedBy?: string
  editedAt?: Date
}

export type AdminOrder = {
  id: string
  number: string
  status: string
  paymentStatus: string
  createdAt: Date
  customer: OrderCustomer
  items: LineItem[]
  totals: DocumentTotals
  // Etiqueta para mostrar. Vacía cuando el pedido viene de una cotización.
  shippingMethod: string
  // Código de `SHIPPING_METHODS`, o vacío si el método vino del checkout.
  shippingMethodCode: string
  vehicle: { vin: string; year: string; make: string; model: string; engine: string }
  // Dirección con la que se calculó el impuesto. Un pedido del checkout no la
  // trae: la dirección está en `customer`.
  shippingAddress: { address1: string; city: string; state: string; zip: string }
  // `manual` cuando el staff fijó el impuesto a mano en la cotización.
  taxSource: string
  // Tarjeta elegida (staff o cliente al pagar); crédito suma el 3%.
  cardType: 'CREDIT' | 'DEBIT' | ''
  quoteNumber: string
  payments: OrderPayment[]
  refunds: OrderRefund[]
  // Los dos montos los calcula el backend: el saldo descuenta también los
  // reembolsos que la pasarela todavía no confirmó.
  amountRefunded: number
  refundableAmount: number
  // Envío, separado de `status`. `trackingUrl` lo arma el backend según el
  // transportista y es `null` para `OTHER`.
  fulfillmentStatus: FulfillmentStatus
  carrier: string
  trackingNumber: string
  trackingUrl: string | null
  shippedAt: Date | null
  deliveredAt: Date | null
  internalNotes: OrderNote[]
}

// Misma regla que `update_order_fulfillment`: solo avanza un pedido cobrado
// (un reembolso total no cuenta) y no cerrado. El backend la vuelve a aplicar.
const CLOSED_ORDER_STATUSES = ['CANCELLED', 'REJECTED']

export function canFulfill(order: AdminOrder): boolean {
  return (
    CHARGED_PAYMENT_STATUSES.includes(order.paymentStatus) &&
    order.paymentStatus !== 'REFUNDED' &&
    !CLOSED_ORDER_STATUSES.includes(order.status)
  )
}

// Misma regla que `create_admin_payment_link`: sin cobrar y no cerrado. El
// backend la vuelve a aplicar.
export function canSendPaymentLink(order: AdminOrder): boolean {
  return (
    !CHARGED_PAYMENT_STATUSES.includes(order.paymentStatus) &&
    !CLOSED_ORDER_STATUSES.includes(order.status)
  )
}

// Misma regla que `edit_admin_order`: sin cobrar, sin despachar y abierto o
// esperando el pago. El backend la vuelve a aplicar.
const EDITABLE_ORDER_STATUSES = ['OPEN', 'PENDING_PAYMENT']

// Misma regla que `edit_admin_order_prices`: en Processing solo cambian
// precios y números de parte, con el impuesto fijo.
export function canEditPrices(order: AdminOrder): boolean {
  return (
    order.paymentStatus === 'UNPAID' &&
    order.status === 'PROCESSING' &&
    order.fulfillmentStatus === 'UNFULFILLED'
  )
}

export function canEditOrder(order: AdminOrder): boolean {
  return (
    order.paymentStatus === 'UNPAID' &&
    EDITABLE_ORDER_STATUSES.includes(order.status) &&
    order.fulfillmentStatus === 'UNFULFILLED'
  )
}

export function orderCustomerLabel(customer: OrderCustomer): string {
  return customer.name || customer.company || customer.email || 'Customer'
}

export function customerAddress(customer: OrderCustomer): string {
  return [
    customer.address1,
    customer.address2,
    [customer.city, customer.state, customer.zip].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(', ')
}
