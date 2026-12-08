import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'

import { FormError } from '@/components/form-error'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { dashboardKeys } from '@/features/admin/dashboard/query-keys'
import { orderPricesSchema, type OrderPricesValues } from '@/lib/validators/admin-order'

import { editOrderPrices } from '../api'
import { adminOrderKeys } from '../query-keys'
import type { AdminOrder } from '../types'

// En Processing el pedido ya está armado: solo se corrigen precio y número de
// parte. Cantidades, cliente o dirección se cambian duplicando el pedido.
export function EditPricesButton({ order }: { order: AdminOrder }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil className="size-4" aria-hidden="true" />
        Edit prices
      </Button>
      {open ? <PricesEditorDialog order={order} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

function PricesEditorDialog({ order, onClose }: { order: AdminOrder; onClose: () => void }) {
  const queryClient = useQueryClient()
  const form = useForm<OrderPricesValues>({
    resolver: zodResolver(orderPricesSchema),
    defaultValues: {
      items: order.items.map((item) => ({ partNumber: item.partNumber, unitPrice: item.unitPrice })),
    },
  })
  const save = useMutation({
    mutationFn: (values: OrderPricesValues) => editOrderPrices(order.id, values),
    onSuccess: async () => {
      onClose()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminOrderKeys.all }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ])
    },
  })

  function close() {
    if (save.isPending) return
    if (form.formState.isDirty && !window.confirm('You have unsaved changes. Discard them?')) return
    onClose()
  }

  const { errors } = form.formState
  const id = (index: number, name: string) => `prices-${order.id}-${index}-${name}`

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit prices · Order {order.number}</DialogTitle>
          <DialogDescription>
            Change part numbers and prices. Tax stays as it is; the credit card fee is
            recalculated. To change quantities, customer or address, duplicate the order.
          </DialogDescription>
        </DialogHeader>
        <form
          aria-label="Edit prices"
          className="space-y-4"
          noValidate
          onSubmit={form.handleSubmit((values) => save.mutate(values))}
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-2 font-medium">Item</th>
                <th className="py-2 font-medium">Qty</th>
                <th className="py-2 font-medium">Part number</th>
                <th className="py-2 font-medium">Unit price</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, index) => (
                <tr key={`${item.title}-${index}`} className="border-t align-top">
                  <td className="py-2 pr-2">{item.title}</td>
                  <td className="py-2 pr-2 tabular-nums">{item.quantity}</td>
                  <td className="py-2 pr-2">
                    <Input
                      id={id(index, 'part')}
                      aria-label={`Part number for ${item.title}`}
                      {...form.register(`items.${index}.partNumber`)}
                    />
                  </td>
                  <td className="py-2">
                    <Input
                      id={id(index, 'price')}
                      type="number"
                      min={0}
                      step="0.01"
                      aria-label={`Unit price for ${item.title}`}
                      aria-invalid={errors.items?.[index]?.unitPrice ? true : undefined}
                      {...form.register(`items.${index}.unitPrice`, { valueAsNumber: true })}
                    />
                    {errors.items?.[index]?.unitPrice ? (
                      <p className="mt-1 text-xs text-destructive">
                        {errors.items[index]?.unitPrice?.message}
                      </p>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save prices'}
            </Button>
          </div>
          <FormError error={save.error} />
        </form>
      </DialogContent>
    </Dialog>
  )
}
