import { Calculator } from 'lucide-react'
import { useState } from 'react'
import { useWatch, type UseFormReturn } from 'react-hook-form'

import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { formatMoney } from '@/lib/money'
import type { AdminQuoteValues } from '@/lib/validators/admin-quote'

import { estimateQuoteTax } from '../api'
import type { QuoteTaxSource } from '../types'

export type SavedQuoteTax = {
  amount: number
  source: QuoteTaxSource
  description: string
}

type QuoteTaxControlsProps = {
  form: UseFormReturn<AdminQuoteValues>
  // Solo con `tax_exemptions.review`: el backend rechaza el override sin él.
  canOverride: boolean
  quoteId?: string
  customerId?: string
  savedTax?: SavedQuoteTax
}

const SOURCE_LABELS: Record<Exclude<QuoteTaxSource, ''>, string> = {
  calculated: 'Calculated',
  exempt: 'Tax exempt',
  manual: 'Manual override',
}

// La suma solo arma el pedido de estimación. El impuesto que vale es el que
// recalcula el backend al guardar.
function requestAmounts(items: AdminQuoteValues['items']) {
  const finite = (value: number) => (Number.isFinite(value) ? value : 0)
  return items.reduce(
    (totals, item) => ({
      subtotal: totals.subtotal + finite(item.quantity) * finite(item.unitPrice),
      coreCharge: totals.coreCharge + finite(item.quantity) * finite(item.coreCharge),
    }),
    { subtotal: 0, coreCharge: 0 },
  )
}

export function QuoteTaxControls({
  form,
  canOverride,
  quoteId,
  customerId,
  savedTax,
}: QuoteTaxControlsProps) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [estimate, setEstimate] = useState<{ tax: number; source: string } | null>(null)
  const items = useWatch({ control: form.control, name: 'items' })
  const shipping = useWatch({ control: form.control, name: 'shipping' })
  const address = useWatch({ control: form.control, name: 'shippingAddress' })
  const customerEmail = useWatch({ control: form.control, name: 'customer.email' })
  const overriding = useWatch({ control: form.control, name: 'taxOverride.enabled' })
  const errors = form.formState.errors
  const manual = canOverride && overriding

  async function calculate() {
    setPending(true)
    setError(null)
    try {
      const amounts = requestAmounts(items ?? [])
      const result = await estimateQuoteTax({
        subtotal: amounts.subtotal,
        coreCharge: amounts.coreCharge,
        shipping: Number.isFinite(shipping) ? shipping : 0,
        address: address ?? { address1: '', city: '', state: '', zip: '' },
        quoteId,
        customerId,
        email: customerEmail ?? '',
      })
      form.setValue('tax', result.tax, { shouldDirty: true, shouldValidate: true })
      form.setValue('taxOverride.enabled', false, { shouldDirty: true })
      setEstimate({ tax: result.tax, source: result.source })
    } catch (caught) {
      // Sin esto quedaba a la vista la estimación anterior junto al error.
      setEstimate(null)
      setError(caught)
    } finally {
      setPending(false)
    }
  }

  let shown: { amount: string; source: string }
  if (estimate) {
    shown = { amount: formatMoney(estimate.tax), source: `Estimate: ${estimate.source}` }
  } else if (savedTax?.source) {
    const label = SOURCE_LABELS[savedTax.source]
    shown = {
      amount: formatMoney(savedTax.amount),
      source: savedTax.description ? `${label} (${savedTax.description})` : label,
    }
  } else {
    shown = { amount: '—', source: 'Calculated when you save' }
  }

  return (
    <div className="space-y-2">
      {/* Una sola línea: estimar, override y el monto con su origen. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => void calculate()}>
          <Calculator className="size-4" aria-hidden="true" />
          {pending ? 'Calculating…' : 'Estimate tax'}
        </Button>
        {canOverride ? (
          <label className="flex items-center gap-2">
            <input type="checkbox" {...form.register('taxOverride.enabled')} />
            Manual override
          </label>
        ) : null}
        {manual ? null : (
          <dl aria-label="Tax" className="flex flex-wrap items-center gap-x-3">
            <div className="flex gap-1.5">
              <dt className="font-medium">Tax</dt>
              <dd>{shown.amount}</dd>
            </div>
            <div className="flex gap-1.5 text-muted-foreground">
              <dt>Source</dt>
              <dd>{shown.source}</dd>
            </div>
          </dl>
        )}
      </div>
      {manual ? (
        <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
          <FormField
            id="quote-tax"
            label="Tax"
            type="number"
            min={0}
            step="0.01"
            error={errors.tax?.message}
            {...form.register('tax', { valueAsNumber: true })}
          />
          <FormField
            id="quote-tax-override-reason"
            label="Override reason"
            error={errors.taxOverride?.reason?.message}
            {...form.register('taxOverride.reason')}
          />
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Tax is recalculated from the ship-to address when you save.
        </p>
      )}
      {error ? <FormError error={error} /> : null}
    </div>
  )
}
