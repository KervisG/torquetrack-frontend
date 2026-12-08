import { z } from 'zod'

const address = z.object({
  name: z.string().trim(),
  company: z.string().trim(),
  address1: z.string().trim().min(1, 'Enter the street address'),
  address2: z.string().trim(),
  city: z.string().trim().min(1, 'Enter the city'),
  state: z.string().trim().min(1, 'Enter the state'),
  zip: z.string().trim().min(1, 'Enter the ZIP'),
  phone: z.string().trim(),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]),
})

// Mismas reglas que `_parse_payload` del backend; el backend sigue siendo
// quien decide.
export const purchaseOrderSchema = z.object({
  supplierName: z.string().trim().min(1, 'Enter the supplier name'),
  supplierEmail: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]),
  supplierPhone: z.string().trim(),
  shipToType: z.enum(['WAREHOUSE', 'CUSTOMER']),
  shipTo: address,
  orderId: z.string().nullable(),
  notes: z.string().trim(),
  items: z
    .array(
      z.object({
        partNumber: z.string().trim(),
        title: z.string().trim().min(1, 'Enter a description'),
        quantity: z.number({ message: 'Enter a quantity' }).int().min(1, 'At least 1'),
      }),
    )
    .min(1, 'Add at least one part'),
})

export type PurchaseOrderValues = z.infer<typeof purchaseOrderSchema>

// Mismas reglas que `_parse` de `apps/purchasing/services/suppliers.py`.
export const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Enter the supplier name'),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]),
  phone: z.string().trim(),
  contactName: z.string().trim(),
})

export type SupplierValues = z.infer<typeof supplierSchema>

export const trackingSchema = z.object({
  carrier: z.string().min(1, 'Choose a carrier'),
  trackingNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{1,64}$/, 'Use 1 to 64 letters, digits or hyphens'),
})

export type TrackingValues = z.infer<typeof trackingSchema>
