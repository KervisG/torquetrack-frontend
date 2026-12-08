// Mismo contrato que `serialize_purchase_order` del backend
// (`apps/purchasing/services/admin.py`).
export const PURCHASE_ORDER_STATUSES = ['DRAFT', 'SENT', 'RECEIVED', 'CANCELLED'] as const

export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number]

export type ShipToType = 'WAREHOUSE' | 'CUSTOMER'

export type PurchaseOrderAddress = {
  name: string
  company: string
  address1: string
  address2: string
  city: string
  state: string
  zip: string
  phone: string
  email: string
}

export type PurchaseOrderItem = { partNumber: string; title: string; quantity: number }

export type PurchaseOrder = {
  id: string
  number: string
  status: PurchaseOrderStatus
  supplierName: string
  supplierEmail: string
  supplierPhone: string
  shipToType: ShipToType
  shipTo: PurchaseOrderAddress
  orderId: string | null
  orderNumber: string | null
  notes: string
  carrier: string | null
  trackingNumber: string | null
  trackingUrl: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
  sentAt: string | null
  items: PurchaseOrderItem[]
}

export type SupplierSuggestion = { name: string; email: string; phone: string; contactName: string }

// Mismo contrato que `serialize_supplier` (`apps/purchasing/services/suppliers.py`).
export type Supplier = SupplierSuggestion & { id: string }

export type PurchaseOrderSuggestions = {
  suppliers: SupplierSuggestion[]
  warehouseAddress: Partial<PurchaseOrderAddress> | null
}

export const STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
}

export const SHIP_TO_OPTIONS = [
  { value: 'WAREHOUSE', label: 'Our warehouse' },
  { value: 'CUSTOMER', label: 'Customer (drop ship)' },
] as const

// Igual que el backend: solo se edita mientras está en borrador o enviada.
export function canEditPurchaseOrder(po: PurchaseOrder): boolean {
  return po.status === 'DRAFT' || po.status === 'SENT'
}

export function addressLine(address: Partial<PurchaseOrderAddress>): string {
  return [
    address.address1,
    address.address2,
    address.city,
    [address.state, address.zip].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(', ')
}
