// Búsqueda de piezas del catálogo que comparten el buscador "Catalog" y el
// campo "Description" de cada línea de la cotización.
import type { AdminProduct } from '@/features/admin/products/types'
import type { QuoteLineValues } from '@/lib/validators/admin-quote'

export function productLine(product: AdminProduct, quantity = 1): QuoteLineValues {
  return {
    productId: product.id,
    title: product.title || product.partNumber || product.id,
    partNumber: product.partNumber || '',
    quantity,
    unitPrice: product.price ?? 0,
    coreCharge: product.coreCharge ?? 0,
  }
}

// Los números de parte se escriben con o sin guiones, puntos o espacios.
const compact = (value: string) => value.replace(/[\s\-./]/g, '')

// Cada palabra buscada tiene que aparecer en algún dato de la pieza: nombre,
// números de parte (propio, OEM, aftermarket, reman, proveedor), marca,
// vehículo, motor, categoría o compatibilidad.
export function matchesSearch(product: AdminProduct, needle: string): boolean {
  if (!needle) return true
  const haystack = [
    product.title,
    product.partNumber,
    product.oemPart,
    product.aftermarketPart,
    product.remanPart,
    product.supplierPartNumber,
    product.manufacturer,
    product.make,
    product.model,
    product.engine,
    product.engineFamily,
    product.engineCode,
    product.category,
    product.fitment,
  ]
    .filter(Boolean)
    .join(' | ')
    .toLowerCase()
  const compactHaystack = compact(haystack)
  return needle
    .split(/\s+/)
    .every((word) => haystack.includes(word) || compactHaystack.includes(compact(word)))
}

// VIN de 17 caracteres: letras y dígitos sin I, O ni Q.
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/

export function looksLikeVin(value: string): boolean {
  return VIN_PATTERN.test(value.trim().toUpperCase())
}
