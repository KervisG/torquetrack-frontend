import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Minus, PackagePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'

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
import { QuoteCatalogPicker } from '@/features/admin/quotes/components/quote-catalog-picker'
import { formatMoney } from '@/lib/money'
import { adminOrderEditSchema, type AdminOrderEditValues } from '@/lib/validators/admin-order'
import type { QuoteLineValues } from '@/lib/validators/admin-quote'

import { editOrderContents } from '../api'
import { adminOrderKeys } from '../query-keys'
import { editValues } from '../edit-values'
import type { AdminOrder } from '../types'

const customLine: QuoteLineValues = {
  title: '',
  partNumber: '',
  quantity: 1,
  unitPrice: 0,
  coreCharge: 0,
}

// El botón de la sección Items: abre un editor solo de piezas. Cliente,
// vehículo y dirección se guardan como están (para eso está "Edit order").
export function EditItemsButton({ order, canSearchCatalog }: { order: AdminOrder; canSearchCatalog: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil className="size-4" aria-hidden="true" />
        Edit items
      </Button>
      {open ? (
        <ItemsEditorDialog
          order={order}
          canSearchCatalog={canSearchCatalog}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  )
}

type ItemsEditorDialogProps = {
  order: AdminOrder
  canSearchCatalog: boolean
  onClose: () => void
}

// El subtotal es una estimación para guiar al staff; el backend recalcula
// totales e impuesto al guardar y el detalle muestra los suyos.
function ItemsEditorDialog({ order, canSearchCatalog, onClose }: ItemsEditorDialogProps) {
  const queryClient = useQueryClient()
  const form = useForm<AdminOrderEditValues>({
    resolver: zodResolver(adminOrderEditSchema),
    defaultValues: editValues(order),
  })
  const items = useFieldArray({ control: form.control, name: 'items' })
  const lines = useWatch({ control: form.control, name: 'items' }) ?? []
  const save = useMutation({
    mutationFn: (values: AdminOrderEditValues) => editOrderContents(order.id, values),
    onSuccess: async () => {
      onClose()
      // El total del pedido entra en las ventas del dashboard.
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

  // Elegir del catálogo una pieza que ya está suma una unidad en vez de
  // repetir la línea.
  function addFromCatalog(line: QuoteLineValues) {
    const index = line.productId
      ? lines.findIndex((current) => current?.productId === line.productId)
      : -1
    if (index >= 0) {
      changeQuantity(index, 1)
      return
    }
    items.append(line)
  }

  function changeQuantity(index: number, delta: number) {
    const current = Number(lines[index]?.quantity) || 0
    form.setValue(`items.${index}.quantity`, Math.max(1, current + delta), {
      shouldDirty: true,
      shouldValidate: true,
    })
  }

  const subtotal = lines.reduce(
    (sum, line) =>
      sum +
      (Number(line?.quantity) || 0) * ((Number(line?.unitPrice) || 0) + (Number(line?.coreCharge) || 0)),
    0,
  )
  const unitCount = lines.reduce((sum, line) => sum + (Number(line?.quantity) || 0), 0)
  const { errors } = form.formState
  // Este editor no muestra cliente ni dirección: si eso no valida, se avisa.
  const hiddenError = errors.customer || errors.shippingAddress || errors.vehicle
  const id = (name: string) => `items-edit-${order.id}-${name}`

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent className="max-h-[100dvh] gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-2rem)] sm:max-w-4xl">
        <DialogHeader className="shrink-0 space-y-1 border-b px-6 py-4 pr-12">
          <DialogTitle>Edit items · Order {order.number}</DialogTitle>
          <DialogDescription>
            Search the catalog to add parts, or adjust quantities. Totals and tax are recalculated
            when you save, and open payment links are cancelled.
          </DialogDescription>
        </DialogHeader>
        <form
          aria-label="Edit items"
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={form.handleSubmit((values) => save.mutate(values))}
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
            {canSearchCatalog ? (
              <QuoteCatalogPicker
                vehicle={order.vehicle}
                canSearch={canSearchCatalog}
                onAdd={addFromCatalog}
              />
            ) : null}

            <div className="space-y-2">
              {items.fields.length ? (
                <div className="hidden grid-cols-[minmax(0,1fr)_8.5rem_6.5rem_6.5rem_6rem_2.25rem] gap-3 px-3 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:grid">
                  <span>Part</span>
                  <span className="text-center">Qty</span>
                  <span className="text-right">Unit price</span>
                  <span className="text-right">Core</span>
                  <span className="text-right">Total</span>
                  <span />
                </div>
              ) : (
                <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No items yet. Search the catalog or add a custom item.
                </p>
              )}

              {items.fields.map((field, index) => {
                const line = lines[index]
                const lineErrors = errors.items?.[index]
                const lineTotal =
                  (Number(line?.quantity) || 0) *
                  ((Number(line?.unitPrice) || 0) + (Number(line?.coreCharge) || 0))
                const label = line?.title || line?.partNumber || `line ${index + 1}`
                return (
                  <div
                    key={field.id}
                    className="grid items-center gap-3 rounded-md border p-3 sm:grid-cols-[minmax(0,1fr)_8.5rem_6.5rem_6.5rem_6rem_2.25rem]"
                  >
                    <div className="min-w-0 space-y-1">
                      <Input
                        id={id(`title-${index}`)}
                        aria-label={`Description for line ${index + 1}`}
                        placeholder="Description"
                        className="h-8 font-medium"
                        aria-invalid={Boolean(lineErrors?.title)}
                        {...form.register(`items.${index}.title`)}
                      />
                      <Input
                        id={id(`part-${index}`)}
                        aria-label={`Part number for line ${index + 1}`}
                        placeholder="Part #"
                        className="h-7 text-xs text-muted-foreground"
                        {...form.register(`items.${index}.partNumber`)}
                      />
                      {lineErrors?.title?.message ? (
                        <p className="text-xs text-destructive">{lineErrors.title.message}</p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="size-8 p-0"
                        aria-label={`Decrease quantity of ${label}`}
                        disabled={(Number(line?.quantity) || 0) <= 1}
                        onClick={() => changeQuantity(index, -1)}
                      >
                        <Minus className="size-4" aria-hidden="true" />
                      </Button>
                      <Input
                        id={id(`qty-${index}`)}
                        aria-label={`Quantity of ${label}`}
                        type="number"
                        min={1}
                        step={1}
                        className="h-8 w-14 text-center"
                        aria-invalid={Boolean(lineErrors?.quantity)}
                        {...form.register(`items.${index}.quantity`, { valueAsNumber: true })}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="size-8 p-0"
                        aria-label={`Increase quantity of ${label}`}
                        onClick={() => changeQuantity(index, 1)}
                      >
                        <Plus className="size-4" aria-hidden="true" />
                      </Button>
                    </div>

                    <Input
                      id={id(`price-${index}`)}
                      aria-label={`Unit price of ${label}`}
                      type="number"
                      min={0}
                      step="0.01"
                      className="h-8 text-right"
                      aria-invalid={Boolean(lineErrors?.unitPrice)}
                      {...form.register(`items.${index}.unitPrice`, { valueAsNumber: true })}
                    />
                    <Input
                      id={id(`core-${index}`)}
                      aria-label={`Core charge of ${label}`}
                      type="number"
                      min={0}
                      step="0.01"
                      className="h-8 text-right"
                      aria-invalid={Boolean(lineErrors?.coreCharge)}
                      {...form.register(`items.${index}.coreCharge`, { valueAsNumber: true })}
                    />
                    <p className="text-right text-sm font-medium">{formatMoney(lineTotal)}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="size-9 p-0 text-muted-foreground hover:text-destructive"
                      aria-label={`Remove ${label}`}
                      onClick={() => items.remove(index)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                    {lineErrors?.quantity?.message || lineErrors?.unitPrice?.message || lineErrors?.coreCharge?.message ? (
                      <p className="text-xs text-destructive sm:col-span-6">
                        {lineErrors?.quantity?.message ??
                          lineErrors?.unitPrice?.message ??
                          lineErrors?.coreCharge?.message}
                      </p>
                    ) : null}
                  </div>
                )
              })}

              {errors.items?.root?.message || errors.items?.message ? (
                <p className="text-sm text-destructive">
                  {errors.items?.root?.message ?? errors.items?.message}
                </p>
              ) : null}

              <Button type="button" variant="outline" size="sm" onClick={() => items.append(customLine)}>
                <PackagePlus className="size-4" aria-hidden="true" />
                Add custom item
              </Button>
            </div>

            {order.taxSource === 'manual' ? (
              <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                This order has a manual tax amount. Saving recalculates tax and removes it.
              </p>
            ) : null}
            {hiddenError ? (
              <p className="text-sm text-destructive">
                Customer, vehicle or address details are incomplete. Fix them with Edit order.
              </p>
            ) : null}
            <FormError error={save.error} />
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t px-6 py-4">
            <div className="text-sm">
              <p className="font-medium">
                Items subtotal: {formatMoney(subtotal)}
              </p>
              <p className="text-muted-foreground">
                {lines.length} {lines.length === 1 ? 'line' : 'lines'} · {unitCount}{' '}
                {unitCount === 1 ? 'unit' : 'units'} · tax recalculated on save
              </p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? 'Saving…' : 'Save items'}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
