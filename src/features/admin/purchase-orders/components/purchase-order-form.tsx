import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Send, Trash2 } from 'lucide-react'
import { useFieldArray, useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'

import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form-field'
import { SelectField } from '@/components/select-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { purchaseOrderSchema, type PurchaseOrderValues } from '@/lib/validators/purchase-order'

import { SHIP_TO_OPTIONS, type PurchaseOrderAddress, type PurchaseOrderSuggestions } from '../types'

type PurchaseOrderFormProps = {
  defaultValues: PurchaseOrderValues
  suggestions?: PurchaseOrderSuggestions
  // Dirección del cliente del pedido de origen, para volver a ella al cambiar
  // de bodega a cliente.
  customerAddress?: PurchaseOrderAddress
  submitting: boolean
  error: unknown
  submitLabel: string
  // `send`: guardar y mandar el PDF al proveedor en un solo paso.
  onSubmit: (values: PurchaseOrderValues, send: boolean) => void
  onCancel: () => void
}

export const EMPTY_ADDRESS: PurchaseOrderAddress = {
  name: '',
  company: '',
  address1: '',
  address2: '',
  city: '',
  state: '',
  zip: '',
  phone: '',
  email: '',
}

const ADDRESS_FIELDS = [
  { key: 'name', label: 'Name' },
  { key: 'company', label: 'Company' },
  { key: 'address1', label: 'Street address' },
  { key: 'address2', label: 'Apt, suite (optional)' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'zip', label: 'ZIP' },
  { key: 'phone', label: 'Phone' },
] as const

// Presentacional: los datos llegan por props y el guardado lo hace la página.
export function PurchaseOrderForm({
  defaultValues,
  suggestions,
  customerAddress,
  submitting,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: PurchaseOrderFormProps) {
  const form = useForm<PurchaseOrderValues>({
    resolver: zodResolver(purchaseOrderSchema),
    defaultValues,
  })
  const items = useFieldArray({ control: form.control, name: 'items' })
  const { errors } = form.formState
  const shipToType = form.watch('shipToType')

  // Elegir un proveedor guardado completa su email y teléfono.
  function pickSupplier(name: string) {
    const match = suggestions?.suppliers.find(
      (supplier) => supplier.name.toLowerCase() === name.trim().toLowerCase(),
    )
    if (!match) return
    form.setValue('supplierEmail', match.email, { shouldValidate: true })
    form.setValue('supplierPhone', match.phone)
  }

  // Sin email no hay a dónde mandar el PDF: se avisa antes de guardar.
  const submitAndSend = form.handleSubmit((values) => {
    if (!values.supplierEmail) {
      form.setError(
        'supplierEmail',
        { type: 'required', message: 'Enter the supplier email to send the purchase order' },
        { shouldFocus: true },
      )
      return
    }
    onSubmit(values, true)
  })

  function changeShipTo(type: 'WAREHOUSE' | 'CUSTOMER') {
    const next =
      type === 'WAREHOUSE'
        ? { ...EMPTY_ADDRESS, ...(suggestions?.warehouseAddress ?? {}) }
        : (customerAddress ?? EMPTY_ADDRESS)
    form.setValue('shipTo', next)
  }

  return (
    <form
      aria-label="Purchase order"
      className="space-y-8"
      noValidate
      onSubmit={form.handleSubmit((values) => onSubmit(values, false))}
    >
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Supplier</h2>
          <Link to="/admin/suppliers" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            Manage suppliers
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            id="po-supplier-name"
            label="Supplier name"
            list="po-supplier-suggestions"
            autoComplete="off"
            placeholder="Type to pick a saved supplier"
            error={errors.supplierName?.message}
            {...form.register('supplierName', { onChange: (event) => pickSupplier(event.target.value) })}
          />
          <datalist id="po-supplier-suggestions">
            {suggestions?.suppliers.map((supplier) => (
              <option key={supplier.name} value={supplier.name} />
            ))}
          </datalist>
          <FormField
            id="po-supplier-email"
            label="Supplier email"
            type="email"
            error={errors.supplierEmail?.message}
            {...form.register('supplierEmail')}
          />
          <FormField id="po-supplier-phone" label="Supplier phone" {...form.register('supplierPhone')} />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">Ship to</h2>
        <div className="max-w-xs">
          <SelectField
            id="po-ship-to-type"
            label="Ship to"
            options={SHIP_TO_OPTIONS}
            {...form.register('shipToType', {
              onChange: (event) => changeShipTo(event.target.value),
            })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {ADDRESS_FIELDS.map((field) => (
            <FormField
              key={field.key}
              id={`po-ship-to-${field.key}`}
              label={field.label}
              error={errors.shipTo?.[field.key]?.message}
              {...form.register(`shipTo.${field.key}`)}
            />
          ))}
          {shipToType === 'CUSTOMER' ? (
            <FormField
              id="po-ship-to-email"
              label="Customer email"
              type="email"
              hint="The customer is emailed when you add the tracking number."
              error={errors.shipTo?.email?.message}
              {...form.register('shipTo.email')}
            />
          ) : null}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Parts</h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => items.append({ partNumber: '', title: '', quantity: 1 })}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add part
          </Button>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-2 font-medium">Part number</th>
              <th className="py-2 font-medium">Description</th>
              <th className="w-24 py-2 font-medium">Qty</th>
              <th className="w-10 py-2" aria-label="Remove" />
            </tr>
          </thead>
          <tbody>
            {items.fields.map((field, index) => (
              <tr key={field.id} className="border-t align-top">
                <td className="py-2 pr-2">
                  <Input
                    aria-label={`Part number ${index + 1}`}
                    {...form.register(`items.${index}.partNumber`)}
                  />
                </td>
                <td className="py-2 pr-2">
                  <Input
                    aria-label={`Description ${index + 1}`}
                    aria-invalid={errors.items?.[index]?.title ? true : undefined}
                    {...form.register(`items.${index}.title`)}
                  />
                  {errors.items?.[index]?.title ? (
                    <p className="mt-1 text-xs text-destructive">{errors.items[index]?.title?.message}</p>
                  ) : null}
                </td>
                <td className="py-2 pr-2">
                  <Input
                    type="number"
                    min={1}
                    step={1}
                    aria-label={`Quantity ${index + 1}`}
                    aria-invalid={errors.items?.[index]?.quantity ? true : undefined}
                    {...form.register(`items.${index}.quantity`, { valueAsNumber: true })}
                  />
                </td>
                <td className="py-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove part ${index + 1}`}
                    disabled={items.fields.length === 1}
                    onClick={() => items.remove(index)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {errors.items?.message ? <p className="text-sm text-destructive">{errors.items.message}</p> : null}
      </section>

      <section className="space-y-2">
        <label htmlFor="po-notes" className="text-sm font-medium">
          Notes for the supplier
        </label>
        <textarea
          id="po-notes"
          rows={3}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          {...form.register('notes')}
        />
      </section>

      <FormError error={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="outline" disabled={submitting}>
          {submitLabel}
        </Button>
        <Button type="button" disabled={submitting} onClick={() => void submitAndSend()}>
          <Send className="size-4" aria-hidden="true" />
          {submitting ? 'Saving…' : 'Save & send'}
        </Button>
      </div>
    </form>
  )
}
