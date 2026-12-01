import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'

import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { dashboardKeys } from '@/features/admin/dashboard/query-keys'
import { adminOrderEditSchema, type AdminOrderEditValues } from '@/lib/validators/admin-order'

import { editOrderContents } from '../api'
import { adminOrderKeys } from '../query-keys'
import type { AdminOrder } from '../types'

type OrderEditorDialogProps = {
  order: AdminOrder
  open: boolean
  onOpenChange: (open: boolean) => void
}

const emptyLine = { title: '', partNumber: '', quantity: 1, unitPrice: 0, coreCharge: 0 }

// Un pedido de cotización guarda la dirección del impuesto en
// `shippingAddress`; uno del checkout, en el cliente.
function editValues(order: AdminOrder): AdminOrderEditValues {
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
  }
}

// El lápiz del paso Review: abre el editor del pedido.
export function EditOrderButton({ order }: { order: AdminOrder }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil className="size-4" aria-hidden="true" />
        Edit order
      </Button>
      <OrderEditorDialog order={order} open={open} onOpenChange={setOpen} />
    </>
  )
}

// Presentacional salvo el guardado: los totales los recalcula el backend y el
// detalle muestra los que devolvió.
export function OrderEditorDialog({ order, open, onOpenChange }: OrderEditorDialogProps) {
  const queryClient = useQueryClient()
  const form = useForm<AdminOrderEditValues>({
    resolver: zodResolver(adminOrderEditSchema),
    defaultValues: editValues(order),
  })
  const items = useFieldArray({ control: form.control, name: 'items' })
  const save = useMutation({
    mutationFn: (values: AdminOrderEditValues) => editOrderContents(order.id, values),
    onSuccess: async () => {
      onOpenChange(false)
      // El total del pedido entra en las ventas del dashboard.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminOrderKeys.all }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ])
    },
  })

  function handleOpenChange(next: boolean) {
    if (next) {
      form.reset(editValues(order))
      save.reset()
      onOpenChange(true)
      return
    }
    if (save.isPending) return
    if (form.formState.isDirty && !window.confirm('You have unsaved changes. Discard them?')) {
      return
    }
    onOpenChange(false)
  }

  const { errors } = form.formState
  const field = (name: string) => `order-edit-${order.id}-${name}`

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[100dvh] gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-2rem)] sm:max-w-5xl">
        <DialogHeader className="shrink-0 space-y-1 border-b px-6 py-4 pr-12">
          <DialogTitle>Edit order {order.number}</DialogTitle>
          <DialogDescription>
            Totals and tax are recalculated when you save. Open payment links are cancelled.
          </DialogDescription>
        </DialogHeader>
        <form
          aria-label="Edit order"
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={form.handleSubmit((values) => save.mutate(values))}
        >
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-4">
            <fieldset className="space-y-4">
              <legend className="text-base font-semibold">Customer</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id={field('name')}
                  label="Name"
                  aria-required
                  error={errors.customer?.name?.message}
                  {...form.register('customer.name')}
                />
                <FormField id={field('company')} label="Company" {...form.register('customer.company')} />
                <FormField
                  id={field('email')}
                  label="Email"
                  type="email"
                  error={errors.customer?.email?.message}
                  {...form.register('customer.email')}
                />
                <FormField id={field('phone')} label="Phone" {...form.register('customer.phone')} />
              </div>
            </fieldset>

            <fieldset className="space-y-4">
              <legend className="text-base font-semibold">Shipping address</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id={field('address1')} label="Address" {...form.register('shippingAddress.address1')} />
                <FormField id={field('address2')} label="Address line 2" {...form.register('shippingAddress.address2')} />
                <FormField id={field('city')} label="City" {...form.register('shippingAddress.city')} />
                <div className="grid grid-cols-2 gap-4">
                  <FormField id={field('state')} label="State" maxLength={2} {...form.register('shippingAddress.state')} />
                  <FormField id={field('zip')} label="ZIP" {...form.register('shippingAddress.zip')} />
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-4">
              <legend className="text-base font-semibold">Vehicle</legend>
              <div className="grid gap-4 sm:grid-cols-5">
                <FormField id={field('year')} label="Year" {...form.register('vehicle.year')} />
                <FormField id={field('make')} label="Make" {...form.register('vehicle.make')} />
                <FormField id={field('model')} label="Model" {...form.register('vehicle.model')} />
                <FormField id={field('engine')} label="Engine" {...form.register('vehicle.engine')} />
                <FormField id={field('vin')} label="VIN" {...form.register('vehicle.vin')} />
              </div>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="text-base font-semibold">Items</legend>
              {items.fields.map((line, index) => {
                const lineErrors = errors.items?.[index]
                return (
                  <div
                    key={line.id}
                    className="grid items-start gap-3 rounded-md border p-3 sm:grid-cols-[2fr_1fr_5rem_7rem_7rem_auto]"
                  >
                    <FormField
                      id={field(`title-${index}`)}
                      label="Description"
                      error={lineErrors?.title?.message}
                      {...form.register(`items.${index}.title`)}
                    />
                    <FormField
                      id={field(`part-${index}`)}
                      label="Part #"
                      {...form.register(`items.${index}.partNumber`)}
                    />
                    <FormField
                      id={field(`qty-${index}`)}
                      label="Qty"
                      type="number"
                      min={1}
                      step={1}
                      error={lineErrors?.quantity?.message}
                      {...form.register(`items.${index}.quantity`, { valueAsNumber: true })}
                    />
                    <FormField
                      id={field(`price-${index}`)}
                      label="Unit price"
                      type="number"
                      min={0}
                      step="0.01"
                      error={lineErrors?.unitPrice?.message}
                      {...form.register(`items.${index}.unitPrice`, { valueAsNumber: true })}
                    />
                    <FormField
                      id={field(`core-${index}`)}
                      label="Core"
                      type="number"
                      min={0}
                      step="0.01"
                      error={lineErrors?.coreCharge?.message}
                      {...form.register(`items.${index}.coreCharge`, { valueAsNumber: true })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="mt-7 size-9 p-0"
                      aria-label={`Remove line ${index + 1}`}
                      onClick={() => items.remove(index)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                )
              })}
              {errors.items?.root?.message || errors.items?.message ? (
                <p className="text-sm text-destructive">
                  {errors.items?.root?.message ?? errors.items?.message}
                </p>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={() => items.append(emptyLine)}>
                <Plus className="size-4" aria-hidden="true" />
                Add line
              </Button>
            </fieldset>

            {order.taxSource === 'manual' ? (
              <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                This order has a manual tax amount. Saving recalculates tax and removes it.
              </p>
            ) : null}
            <FormError error={save.error} />
          </div>
          <div className="flex shrink-0 justify-end gap-2 border-t px-6 py-4">
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
