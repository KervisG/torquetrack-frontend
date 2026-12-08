import { useQuery } from '@tanstack/react-query'
import { Loader2, Search } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'

import { FormError } from '@/components/form-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { listAdminProducts } from '@/features/admin/products/api'
import { adminProductKeys } from '@/features/admin/products/query-keys'
import type { AdminProduct } from '@/features/admin/products/types'
import { productMatchesVinVehicle } from '@/features/storefront/catalog/filter-products'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'

import { decodeQuoteVin } from '../api'
import { looksLikeVin, matchesSearch } from '../catalog-search'
import type { QuoteVehicle } from '../types'

type QuoteLineDescriptionProps = {
  id: string
  value: string
  error?: string
  canSearch: boolean
  registration: UseFormRegisterReturn
  onPick: (product: AdminProduct) => void
}

// Hace falta escribir algo antes de sugerir: el campo sigue siendo texto
// libre para piezas que no están en el catálogo.
const MIN_CHARS = 2
const MAX_PARTS = 8

// "Description" de una línea. Al escribir sugiere piezas del catálogo y elegir
// una completa la línea; sin elegir, queda lo escrito. Con un VIN, la lupa (o
// Enter) lo decodifica solo para listar las piezas que le sirven: la sección
// Vehicle de la cotización no cambia.
export function QuoteLineDescription({
  id,
  value,
  error,
  canSearch,
  registration,
  onPick,
}: QuoteLineDescriptionProps) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  // Vehículo del VIN buscado en esta línea: la lista muestra sus piezas.
  const [vinVehicle, setVinVehicle] = useState<QuoteVehicle | null>(null)
  const [vinPending, setVinPending] = useState(false)
  const [vinError, setVinError] = useState<unknown>(null)
  const listId = useId()
  const products = useQuery({
    queryKey: adminProductKeys.list(),
    queryFn: listAdminProducts,
    enabled: canSearch,
  })

  const needle = value.trim().toLowerCase()
  const catalog = (products.data ?? []).filter((product) => product.active !== false)
  const fitMode = vinVehicle !== null
  let hits: AdminProduct[] = []
  if (canSearch && vinVehicle) {
    hits = catalog.filter((product) => productMatchesVinVehicle(product, vinVehicle)).slice(0, MAX_PARTS)
  } else if (canSearch && needle.length >= MIN_CHARS && !looksLikeVin(value)) {
    hits = catalog.filter((product) => matchesSearch(product, needle)).slice(0, MAX_PARTS)
  }
  const showList = open && hits.length > 0
  const showEmpty = fitMode && hits.length === 0 && !vinPending
  const errorId = error ? `${id}-error` : undefined

  function pick(product: AdminProduct) {
    onPick(product)
    setOpen(false)
    setVinVehicle(null)
    setActive(0)
  }

  async function search() {
    setVinError(null)
    if (!looksLikeVin(value)) {
      // Texto: la lupa abre las sugerencias del catálogo.
      setOpen(true)
      return
    }
    setVinPending(true)
    try {
      const result = await decodeQuoteVin(value.trim().toUpperCase())
      setVinVehicle(result.vehicle)
      setActive(0)
      setOpen(true)
    } catch (caught) {
      setVinError(caught)
    } finally {
      setVinPending(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !showList && looksLikeVin(value)) {
      event.preventDefault()
      void search()
      return
    }
    if (!showList) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((current) => (current + step + hits.length) % hits.length)
    } else if (event.key === 'Enter') {
      // Enter elige la pieza marcada y no envía la cotización.
      event.preventDefault()
      if (hits[active]) pick(hits[active])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div className="relative space-y-2">
      <Label htmlFor={id}>Description</Label>
      <div className="relative">
        <Input
          id={id}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList ? `${listId}-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          autoComplete="off"
          className={cn('pr-10', error && 'border-destructive focus-visible:ring-destructive')}
          placeholder="Part name, part # or VIN"
          {...registration}
          onChange={(event) => {
            void registration.onChange(event)
            setActive(0)
            setVinVehicle(null)
            setVinError(null)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={(event) => {
            void registration.onBlur(event)
            setOpen(false)
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          aria-label="Search part or VIN"
          title="Search part or VIN"
          disabled={vinPending}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md text-muted-foreground hover:text-foreground disabled:opacity-50"
          // `mousedown` evita que el blur cierre la lista antes del click.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => void search()}
        >
          {vinPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={fitMode ? 'Parts that fit this vehicle' : 'Matching parts'}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-md border bg-popover py-1 text-popover-foreground shadow-lg"
        >
          {fitMode ? (
            <li role="presentation" className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Fits {[vinVehicle?.year, vinVehicle?.make, vinVehicle?.model].filter(Boolean).join(' ')}
            </li>
          ) : null}
          {hits.map((product, index) => (
            <li
              key={product.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm',
                index === active && 'bg-accent text-accent-foreground',
              )}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => pick(product)}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{product.title || product.partNumber}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[product.partNumber, product.category].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="shrink-0 text-muted-foreground">{formatMoney(product.price ?? 0)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {showEmpty ? (
        <p className="text-xs text-muted-foreground">
          No catalog parts fit this vehicle. Type a description instead.
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {vinError ? <FormError error={vinError} /> : null}
    </div>
  )
}
