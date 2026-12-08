import { apiRequest } from '@/lib/api-client'
import type { PurchaseOrderValues, SupplierValues, TrackingValues } from '@/lib/validators/purchase-order'

import type { PurchaseOrder, PurchaseOrderSuggestions, Supplier } from './types'

const BASE = '/admin/purchase-orders'

function path(id: string, action = ''): string {
  return `${BASE}/${encodeURIComponent(id)}${action ? `/${action}` : ''}`
}

export function listPurchaseOrders(): Promise<PurchaseOrder[]> {
  return apiRequest(BASE)
}

export function getPurchaseOrder(id: string): Promise<PurchaseOrder> {
  return apiRequest(path(id))
}

export function getPurchaseOrderSuggestions(): Promise<PurchaseOrderSuggestions> {
  return apiRequest(`${BASE}/suggestions`)
}

export function createPurchaseOrder(values: PurchaseOrderValues): Promise<PurchaseOrder> {
  return apiRequest(BASE, { method: 'POST', body: JSON.stringify(values) })
}

export function updatePurchaseOrder(id: string, values: PurchaseOrderValues): Promise<PurchaseOrder> {
  return apiRequest(path(id), { method: 'PUT', body: JSON.stringify(values) })
}

export function deletePurchaseOrder(id: string): Promise<{ ok: true }> {
  return apiRequest(path(id), { method: 'DELETE' })
}

// Manda el PDF al proveedor; un borrador pasa a SENT.
export function sendPurchaseOrder(id: string): Promise<PurchaseOrder> {
  return apiRequest(path(id, 'send'), { method: 'POST' })
}

export function changePurchaseOrderStatus(
  id: string,
  status: 'RECEIVED' | 'CANCELLED',
): Promise<PurchaseOrder> {
  return apiRequest(path(id, 'status'), { method: 'POST', body: JSON.stringify({ status }) })
}

// Si la orden va al cliente y tiene su email, el backend le avisa.
export function updatePurchaseOrderTracking(
  id: string,
  values: TrackingValues,
): Promise<PurchaseOrder & { customerNotified: boolean }> {
  return apiRequest(path(id, 'tracking'), { method: 'PUT', body: JSON.stringify(values) })
}

export function purchaseOrderPdfUrl(id: string): string {
  return `/api${path(id, 'pdf')}/`
}

const SUPPLIERS = '/admin/suppliers'

export function listSuppliers(): Promise<Supplier[]> {
  return apiRequest(SUPPLIERS)
}

export function createSupplier(values: SupplierValues): Promise<Supplier> {
  return apiRequest(SUPPLIERS, { method: 'POST', body: JSON.stringify(values) })
}

export function updateSupplier(id: string, values: SupplierValues): Promise<Supplier> {
  return apiRequest(`${SUPPLIERS}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(values),
  })
}

// Las órdenes ya hechas guardan su copia de los datos: no cambian.
export function deleteSupplier(id: string): Promise<{ ok: true }> {
  return apiRequest(`${SUPPLIERS}/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
