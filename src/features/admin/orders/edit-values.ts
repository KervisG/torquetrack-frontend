import type { AdminOrderEditValues } from '@/lib/validators/admin-order'

import type { AdminOrder } from './types'

// Un pedido de cotización guarda la dirección del impuesto en
// `shippingAddress`; uno del checkout, en el cliente.
export function editValues(order: AdminOrder): AdminOrderEditValues {
  const { customer, shippingAddress } = order
  const fromQuote = !customer.state && !customer.zip
  return {
    customer: {
      name: customer.name,
      company: customer.company,
      email: customer.email,
      phone: customer.phone,
    },
    vehicle: { ...order.vehicle },
    shippingAddress: {
      address1: fromQuote ? shippingAddress.address1 : customer.address1,
      address2: customer.address2,
      city: fromQuote ? shippingAddress.city : customer.city,
      state: fromQuote ? shippingAddress.state : customer.state,
      zip: fromQuote ? shippingAddress.zip : customer.zip,
    },
    items: order.items.map((item) => ({
      productId: item.productId,
      title: item.title,
      partNumber: item.partNumber,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      coreCharge: item.coreCharge,
    })),
    cardType: order.cardType,
  }
}
