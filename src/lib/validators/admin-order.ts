import { z } from 'zod'

import { optionalEmail } from './admin-customer'
import { quoteLineSchema } from './admin-quote'

// Edición de un pedido sin cobrar. Misma línea que la cotización: el backend
// las reprecia igual y recalcula el impuesto. Estado y ZIP no se exigen aquí:
// un cliente exento no los necesita y el 400 del servidor trae el motivo.
export const adminOrderEditSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(1, 'Customer name is required'),
    company: z.string().trim(),
    email: optionalEmail,
    phone: z.string().trim(),
  }),
  vehicle: z.object({
    year: z.string().trim(),
    make: z.string().trim(),
    model: z.string().trim(),
    engine: z.string().trim(),
    vin: z.string().trim().toUpperCase(),
  }),
  shippingAddress: z.object({
    address1: z.string().trim(),
    address2: z.string().trim(),
    city: z.string().trim(),
    state: z.string().trim().toUpperCase(),
    zip: z.string().trim(),
  }),
  items: z.array(quoteLineSchema).min(1, 'Add at least one item'),
  // Vacío en pedidos viejos o del checkout: el cliente elige al pagar.
  cardType: z.union([z.enum(['CREDIT', 'DEBIT']), z.literal('')]),
})

export type AdminOrderEditValues = z.infer<typeof adminOrderEditSchema>

// Pedido en Processing: una entrada por línea existente, en el mismo orden.
export const orderPricesSchema = z.object({
  items: z.array(
    z.object({
      partNumber: z.string().trim(),
      unitPrice: z.number({ message: 'Enter a price' }).min(0, 'Price must be 0 or more'),
    }),
  ),
})

export type OrderPricesValues = z.infer<typeof orderPricesSchema>
