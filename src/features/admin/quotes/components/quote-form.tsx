import { zodResolver } from '@hookform/resolvers/zod'
import {
  BookOpen,
  Building2,
  Car,
  CreditCard,
  DollarSign,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  Receipt,
  Save,
  Search,
  Trash2,
  Truck,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Controller, useFieldArray, useForm, useWatch, type FieldPath } from 'react-hook-form'

import { ChoiceSelect } from '@/components/choice-select'
import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form-field'
import { scrollToElement } from '@/components/form-layout'
import { StepPanel } from '@/components/form-steps'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { adminQuoteSchema, CARD_TYPE_OPTIONS, type AdminQuoteValues } from '@/lib/validators/admin-quote'

import { decodeQuoteVin } from '../api'
import { productLine } from '../catalog-search'
import { QuoteCatalogPicker } from './quote-catalog-picker'
import { QuoteCustomerPicker } from './quote-customer-picker'
import { QuoteLineDescription } from './quote-line-description'
import { QuoteTaxControls, type SavedQuoteTax } from './quote-tax-controls'
import { VehicleDetailsCard } from './vehicle-details-card'
import { VehicleFitParts } from './vehicle-fit-parts'
import { EDITABLE_QUOTE_STATUSES, type QuoteVehicle } from '../types'

type QuoteFormProps = {
  defaultValues: AdminQuoteValues
  submitting: boolean
  error: unknown
  onSubmit: (values: AdminQuoteValues) => void
  canSearchCatalog?: boolean
  // Con `customers.view` se puede elegir un cliente guardado en vez de tipearlo.
  canSearchCustomers?: boolean
  // Identifican al cliente de la cotización: el impuesto se estima con su
  // exención, nunca con la del empleado en sesión.
  quoteId?: string
  customerId?: string
  // Con `tax_exemptions.review` el editor ofrece el override manual; sin él
  // el impuesto es de solo lectura (lo calcula el backend al guardar).
  canOverrideTax?: boolean
  savedTax?: SavedQuoteTax
  // El modal suma "Cancel" junto a "Save" y avisa si hay cambios.
  onCancel?: () => void
  onDirtyChange?: (dirty: boolean) => void
}

// Estados con nombre legible y un punto de color, como en el listado.
const STATUS_LABELS: Record<string, string> = {
  BUILDING: 'Building',
  ACTIVE: 'Active',
  CONTACTED: 'Contacted',
  EXPIRED: 'Expired',
  CONVERTED: 'Converted',
  LOST: 'Lost',
}

const STATUS_DOTS: Record<string, string> = {
  BUILDING: 'bg-slate-400',
  ACTIVE: 'bg-emerald-500',
  CONTACTED: 'bg-sky-500',
  EXPIRED: 'bg-amber-500',
  CONVERTED: 'bg-violet-500',
  LOST: 'bg-rose-500',
}

const sectionId = (id: string) => `quote-section-${id}`

function scrollToSection(id: string) {
  scrollToElement(sectionId(id))
}

const emptyLine = {
  title: '',
  partNumber: '',
  quantity: 1,
  unitPrice: 0,
  coreCharge: 0,
}

// Secciones del formulario: si falla la validación, se hace scroll a la
// primera que tiene un error.
const SECTIONS: Array<{ id: string; label: string; fields: FieldPath<AdminQuoteValues>[] }> = [
  { id: 'customer', label: 'Customer', fields: ['customer'] },
  { id: 'vehicle', label: 'Vehicle', fields: ['vehicle'] },
  { id: 'items', label: 'Items', fields: ['items'] },
  {
    id: 'shipping',
    label: 'Shipping & tax',
    fields: ['shippingAddress', 'shipping', 'cardType', 'tax', 'taxOverride', 'status', 'memo'],
  },
]

function vinDecodeNotices(warnings: string[] = [], missing: string[] = []): string[] {
  const notices: string[] = []
  if (warnings.includes('check_digit')) {
    notices.push("This VIN may be mistyped: its check digit doesn't match. Double-check it.")
  }
  if (missing.length) {
    notices.push(`The VIN didn't return: ${missing.join(', ')}. Fill them in by hand.`)
  }
  return notices
}

// Presentacional: no muestra totales. El backend los recalcula al guardar y
// el detalle muestra los que devolvió; un subtotal armado acá sería decorativo.
export function QuoteForm({
  defaultValues,
  submitting,
  error,
  onSubmit,
  canSearchCatalog = false,
  canSearchCustomers = false,
  quoteId,
  customerId,
  canOverrideTax = false,
  savedTax,
  onCancel,
  onDirtyChange,
}: QuoteFormProps) {
  const form = useForm<AdminQuoteValues>({
    resolver: zodResolver(adminQuoteSchema),
    defaultValues: { ...defaultValues, customerId: defaultValues.customerId ?? customerId ?? '' },
  })
  const isDirty = form.formState.isDirty
  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])
  const items = useFieldArray({ control: form.control, name: 'items' })
  const values = useWatch({ control: form.control })
  const vehicle = values.vehicle
  const currentVehicle: QuoteVehicle = {
    year: vehicle?.year ?? '',
    make: vehicle?.make ?? '',
    model: vehicle?.model ?? '',
    engine: vehicle?.engine ?? '',
    vin: vehicle?.vin ?? '',
    details: form.getValues('vehicle.details'),
    specs: form.getValues('vehicle.specs'),
  }
  const [vinError, setVinError] = useState<unknown>(null)
  const [vinPending, setVinPending] = useState(false)
  // Avisos del decode que no bloquean: dígito verificador y campos que el VIN no trajo.
  const [vinNotices, setVinNotices] = useState<string[]>([])
  const errors = form.formState.errors
  const statuses: string[] = [...EDITABLE_QUOTE_STATUSES]
  // Un estado fijado por una acción (EXPIRED, CONVERTED) se conserva tal cual.
  if (!statuses.includes(defaultValues.status)) statuses.unshift(defaultValues.status)

  // Decodifica el VIN y llena la sección Vehicle. Lo usan "Search VIN" y el
  // buscador "Catalog"; el error queda en Vehicle y además se relanza para que
  // el buscador lo muestre.
  async function lookupVin(raw: string): Promise<QuoteVehicle> {
    const vin = raw.trim().toUpperCase()
    setVinPending(true)
    setVinError(null)
    setVinNotices([])
    try {
      const result = await decodeQuoteVin(vin)
      const dirty = { shouldDirty: true }
      form.setValue('vehicle.year', result.vehicle.year, dirty)
      form.setValue('vehicle.make', result.vehicle.make, dirty)
      form.setValue('vehicle.model', result.vehicle.model, dirty)
      form.setValue('vehicle.engine', result.vehicle.engine, dirty)
      form.setValue('vehicle.vin', result.vehicle.vin, dirty)
      form.setValue('vehicle.details', result.vehicle.details, dirty)
      form.setValue('vehicle.specs', result.vehicle.specs, dirty)
      setVinNotices(vinDecodeNotices(result.warnings, result.missingFields))
      return result.vehicle
    } catch (caught) {
      setVinError(caught)
      throw caught
    } finally {
      setVinPending(false)
    }
  }

  // Si la validación falla, lleva a la primera sección con un error.
  const save = form.handleSubmit(onSubmit, (invalid) => {
    const failed = SECTIONS.find((section) =>
      section.fields.some((field) => field.split('.')[0] in invalid),
    )
    if (failed) scrollToSection(failed.id)
  })

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    await save()
  }

  return (
    <form aria-label="Quote" className="space-y-6" noValidate onSubmit={handleSubmit}>
      <StepPanel id={sectionId('customer')} active>
        <fieldset className="space-y-4">
          <SectionTitle icon={UserRound}>Customer</SectionTitle>
          <QuoteCustomerPicker
            canSearch={canSearchCustomers}
            selectedId={values.customerId ?? ''}
            onSelect={(customer) => {
              const dirty = { shouldDirty: true, shouldValidate: true }
              form.setValue('customerId', customer.id, dirty)
              form.setValue('customer.name', customer.name, dirty)
              form.setValue('customer.company', customer.company, dirty)
              form.setValue('customer.email', customer.email ?? '', dirty)
              form.setValue('customer.phone', customer.phone, dirty)
              // Solo pisa la dirección de envío si el cliente tiene una guardada.
              if (customer.address1) {
                form.setValue('shippingAddress.address1', customer.address1, dirty)
                form.setValue('shippingAddress.city', customer.city, dirty)
                form.setValue('shippingAddress.state', customer.state, dirty)
                form.setValue('shippingAddress.zip', customer.zip, dirty)
              }
            }}
            onClear={() => form.setValue('customerId', '', { shouldDirty: true })}
          />
          {/* Cada campo con el ancho de lo que entra: el teléfono es corto. */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1.2fr_1.5fr_10rem]">
            <FormField
              id="quote-customer-name"
              label="Customer name"
              leading={<UserRound />}
              error={errors.customer?.name?.message}
              {...form.register('customer.name')}
            />
            <FormField
              id="quote-customer-company"
              label="Company"
              leading={<Building2 />}
              {...form.register('customer.company')}
            />
            <FormField
              id="quote-customer-email"
              label="Customer email"
              type="email"
              leading={<Mail />}
              error={errors.customer?.email?.message}
              {...form.register('customer.email')}
            />
            <FormField
              id="quote-customer-phone"
              label="Phone"
              type="tel"
              leading={<Phone />}
              {...form.register('customer.phone')}
            />
          </div>
        </fieldset>
      </StepPanel>

      <StepPanel id={sectionId('vehicle')} active>
        <fieldset className="space-y-4">
          <SectionTitle icon={Car}>Vehicle</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-5">
            <FormField id="quote-vehicle-year" label="Year" {...form.register('vehicle.year')} />
            <FormField id="quote-vehicle-make" label="Make" {...form.register('vehicle.make')} />
            <FormField id="quote-vehicle-model" label="Model" {...form.register('vehicle.model')} />
            <FormField id="quote-vehicle-engine" label="Engine" {...form.register('vehicle.engine')} />
            <FormField
              id="quote-vehicle-vin"
              label="VIN"
              maxLength={17}
              action={
                <Button
                  type="button"
                  variant="outline"
                  disabled={vinPending}
                  onClick={() => void lookupVin(form.getValues('vehicle.vin')).catch(() => {})}
                >
                  <Search className="size-4" aria-hidden="true" />
                  {vinPending ? 'Searching…' : 'Search VIN'}
                </Button>
              }
              {...form.register('vehicle.vin')}
            />
          </div>
          {vinError ? <FormError error={vinError} /> : null}
          {vinNotices.length ? (
            <ul
              role="status"
              className="space-y-1 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
            >
              {vinNotices.map((notice) => (
                <li key={notice}>{notice}</li>
              ))}
            </ul>
          ) : null}
          <VehicleDetailsCard vehicle={currentVehicle} />
          <VehicleFitParts
            vehicle={currentVehicle}
            canSearch={canSearchCatalog}
            addedIds={(values.items ?? []).map((item) => item?.productId ?? '').filter(Boolean)}
            onAdd={(line) => items.append(line)}
          />
        </fieldset>
      </StepPanel>

      <StepPanel id={sectionId('items')} active>
        <fieldset className="space-y-4">
          <SectionTitle icon={BookOpen}>Catalog</SectionTitle>
          <QuoteCatalogPicker
            vehicle={currentVehicle}
            canSearch={canSearchCatalog}
            onAdd={(line) => items.append(line)}
            onVinSearch={lookupVin}
          />
        </fieldset>

        <fieldset className="space-y-4">
          <SectionTitle icon={Package}>Items</SectionTitle>
          {items.fields.map((field, index) => {
            const lineErrors = errors.items?.[index]
            return (
              <fieldset
                key={field.id}
                aria-label={`Item ${index + 1}`}
                className="grid gap-3 rounded-md border p-3 sm:grid-cols-[2fr_1fr_5rem_7rem_7rem_auto] sm:items-end"
              >
                <QuoteLineDescription
                  id={`quote-item-${index}-title`}
                  value={values.items?.[index]?.title ?? ''}
                  error={lineErrors?.title?.message}
                  canSearch={canSearchCatalog}
                  // Escribir a mano deja la línea como pieza libre: ya no es la
                  // del catálogo que se eligió antes.
                  registration={form.register(`items.${index}.title`, {
                    onChange: () => form.setValue(`items.${index}.productId`, undefined),
                  })}
                  onPick={(product) => {
                    const line = productLine(product, form.getValues(`items.${index}.quantity`) || 1)
                    form.setValue(`items.${index}`, line, { shouldDirty: true, shouldValidate: true })
                  }}
                />
                <FormField
                  id={`quote-item-${index}-part`}
                  label="Part #"
                  {...form.register(`items.${index}.partNumber`)}
                />
                <FormField
                  id={`quote-item-${index}-qty`}
                  label="Qty"
                  type="number"
                  min={1}
                  step={1}
                  error={lineErrors?.quantity?.message}
                  {...form.register(`items.${index}.quantity`, { valueAsNumber: true })}
                />
                <FormField
                  id={`quote-item-${index}-price`}
                  label="Unit price"
                  type="number"
                  min={0}
                  step="0.01"
                  error={lineErrors?.unitPrice?.message}
                  {...form.register(`items.${index}.unitPrice`, { valueAsNumber: true })}
                />
                <FormField
                  id={`quote-item-${index}-core`}
                  label="Core charge"
                  type="number"
                  min={0}
                  step="0.01"
                  error={lineErrors?.coreCharge?.message}
                  {...form.register(`items.${index}.coreCharge`, { valueAsNumber: true })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Remove item ${index + 1}`}
                  title="Remove item"
                  onClick={() => items.remove(index)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </fieldset>
            )
          })}
          {errors.items?.message || errors.items?.root?.message ? (
            <p className="text-sm text-destructive">
              {errors.items?.message ?? errors.items?.root?.message}
            </p>
          ) : null}
          <Button type="button" variant="outline" onClick={() => items.append({ ...emptyLine })}>
            <Plus className="size-4" aria-hidden="true" />
            Add item
          </Button>
        </fieldset>
      </StepPanel>

      <StepPanel id={sectionId('shipping')} active>
        <fieldset className="space-y-4">
          <SectionTitle icon={Truck}>Ship to</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-[2fr_1.2fr_5rem_7rem]">
            <FormField
              id="quote-ship-address1"
              label="Address"
              leading={<MapPin />}
              {...form.register('shippingAddress.address1')}
            />
            <FormField id="quote-ship-city" label="City" {...form.register('shippingAddress.city')} />
            <FormField
              id="quote-ship-state"
              label="State"
              maxLength={2}
              {...form.register('shippingAddress.state')}
            />
            <FormField id="quote-ship-zip" label="ZIP" {...form.register('shippingAddress.zip')} />
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <SectionTitle icon={Receipt}>Pricing & status</SectionTitle>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
            <div className="w-32">
              <FormField
                id="quote-shipping"
                label="Shipping"
                // block: un <label> en línea toma el alto de línea del bloque y
                // queda más alto que las otras etiquetas de la fila.
                labelClassName="block"
                // Texto con teclado numérico: sin las flechas de un type="number".
                // Solo deja dígitos y un punto decimal.
                type="text"
                inputMode="decimal"
                autoComplete="off"
                leading={<DollarSign />}
                error={errors.shipping?.message}
                {...form.register('shipping', {
                  valueAsNumber: true,
                  onChange: (event: ChangeEvent<HTMLInputElement>) => {
                    const clean = event.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')
                    if (clean !== event.target.value) event.target.value = clean
                  },
                })}
              />
            </div>
            {/* Dos opciones a la vista en vez de un select: se ve de un golpe
                cuál suma el 3%. */}
            {/* Grupo de radios con una etiqueta igual a la de los otros campos:
                un <legend> se ubica distinto y desalinea la fila. */}
            <div
              role="radiogroup"
              aria-labelledby="quote-card-type-label"
              aria-required
              aria-invalid={errors.cardType ? true : undefined}
              aria-describedby={errors.cardType ? 'quote-card-type-error' : undefined}
              className="space-y-2"
            >
              <div className="flex items-center gap-1">
                <span id="quote-card-type-label" className="text-sm font-medium leading-none">
                  Payment card
                </span>
                {/* leading-none: con el alto de línea normal el asterisco agranda
                    la fila de la etiqueta y baja las opciones. */}
                <span aria-hidden="true" className="text-sm leading-none text-destructive">
                  *
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {CARD_TYPE_OPTIONS.filter((option) => option.value).map((option) => (
                  <label
                    key={option.value}
                    className={cn(
                      'flex h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm',
                      values.cardType === option.value
                        ? 'border-foreground bg-muted font-medium'
                        : 'border-input',
                      errors.cardType && 'border-destructive',
                    )}
                  >
                    <input
                      type="radio"
                      value={option.value}
                      className="size-4 accent-foreground"
                      {...form.register('cardType')}
                    />
                    {option.value === 'CREDIT' ? (
                      <CreditCard className="size-4 text-muted-foreground" aria-hidden="true" />
                    ) : (
                      <Wallet className="size-4 text-muted-foreground" aria-hidden="true" />
                    )}
                    {option.label}
                  </label>
                ))}
              </div>
              {errors.cardType ? (
                <p id="quote-card-type-error" className="text-sm text-destructive">
                  {errors.cardType.message}
                </p>
              ) : null}
            </div>
            <Controller
              control={form.control}
              name="status"
              render={({ field }) => (
                <ChoiceSelect
                  id="quote-status"
                  label="Status"
                  className="w-44"
                  value={field.value}
                  onChange={field.onChange}
                  options={statuses.map((status) => ({
                    value: status,
                    label: STATUS_LABELS[status] ?? status,
                    dot: STATUS_DOTS[status],
                  }))}
                />
              )}
            />
          </div>
          <QuoteTaxControls
            form={form}
            canOverride={canOverrideTax}
            quoteId={quoteId}
            customerId={customerId}
            savedTax={savedTax}
          />
          <div className="space-y-2">
            <Label htmlFor="quote-memo">Memo</Label>
            <textarea
              id="quote-memo"
              rows={2}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              {...form.register('memo')}
            />
          </div>
        </fieldset>
      </StepPanel>

      <FormError error={error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {onCancel ? (
          <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={submitting}>
          <Save className="size-4" aria-hidden="true" />
          {submitting ? 'Saving…' : 'Save quote'}
        </Button>
      </div>
    </form>
  )
}

// Título de sección con su ícono; el ícono no cambia el nombre accesible.
function SectionTitle({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <legend className="flex items-center gap-2 text-base font-semibold">
      <span className="grid size-7 place-items-center rounded-md bg-amber-100 text-amber-700">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      {children}
    </legend>
  )
}
