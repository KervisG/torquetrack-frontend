import { useQuery } from '@tanstack/react-query'
import { Search, UserCheck, X } from 'lucide-react'
import { useId, useMemo, useState, type KeyboardEvent } from 'react'

import { FormError } from '@/components/form-error'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { listCustomers } from '@/features/admin/customers/api'
import { matchesCustomerSearch } from '@/features/admin/customers/match-customer'
import { adminCustomerKeys } from '@/features/admin/customers/query-keys'
import type { AdminCustomer } from '@/features/admin/customers/types'
import { cn } from '@/lib/utils'

type QuoteCustomerPickerProps = {
  // Sin `customers.view` no se puede listar clientes: el picker no se muestra.
  canSearch: boolean
  // Cliente vinculado a la cotización (`customerId`); vacío si es uno nuevo.
  selectedId: string
  onSelect: (customer: AdminCustomer) => void
  onClear: () => void
}

const MAX_RESULTS = 8

function describe(customer: AdminCustomer): string {
  return [customer.company, customer.phone, customer.email].filter(Boolean).join(' · ')
}

// Busca un cliente guardado por nombre, empresa, email, teléfono o número y
// rellena la cotización con sus datos; escribir a mano sigue siendo posible.
export function QuoteCustomerPicker({
  canSearch,
  selectedId,
  onSelect,
  onClear,
}: QuoteCustomerPickerProps) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  const customers = useQuery({
    queryKey: adminCustomerKeys.list(),
    queryFn: listCustomers,
    enabled: canSearch,
  })
  const results = useMemo(() => {
    if (!text.trim()) return []
    return (customers.data ?? [])
      .filter((customer) => matchesCustomerSearch(customer, text))
      .slice(0, MAX_RESULTS)
  }, [customers.data, text])
  const selected = selectedId
    ? (customers.data ?? []).find((customer) => customer.id === selectedId)
    : undefined

  if (!canSearch) return null

  function pick(customer: AdminCustomer) {
    onSelect(customer)
    setText('')
    setOpen(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open || results.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => (index + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => (index - 1 + results.length) % results.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      pick(results[active])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  const optionId = (index: number) => `${listId}-${index}`

  return (
    <div className="space-y-2">
      <Label htmlFor="quote-customer-search">Find existing customer</Label>
      <div className="relative">
        <div className="flex min-h-10 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            id="quote-customer-search"
            type="search"
            role="combobox"
            aria-expanded={open && results.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && results[active] ? optionId(active) : undefined}
            autoComplete="off"
            placeholder="Name, company, email, phone or customer #"
            className="min-w-40 flex-1 bg-transparent py-2 outline-none placeholder:text-muted-foreground"
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setActive(0)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={handleKeyDown}
          />
        </div>
        {open && text.trim() ? (
          <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg">
            {customers.isPending ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">Loading customers…</p>
            ) : customers.error ? (
              <div className="px-3 py-2">
                <FormError error={customers.error} />
              </div>
            ) : results.length === 0 ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">
                No matching customers. Fill in the fields below to add a new one.
              </p>
            ) : (
              <ul id={listId} role="listbox" aria-label="Customers" className="py-1">
                {results.map((customer, index) => (
                  <li
                    key={customer.id}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === active}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm',
                      index === active && 'bg-accent text-accent-foreground',
                    )}
                    // `mousedown` evita que el blur cierre la lista antes del click.
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => pick(customer)}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {customer.name || customer.company || customer.email || 'Unnamed customer'}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {describe(customer)}
                      </span>
                    </span>
                    {customer.number ? (
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">
                        {customer.number}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
      {selectedId ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <UserCheck className="size-4 text-emerald-600" aria-hidden="true" />
          <span>
            Linked to saved customer
            {selected ? ` ${selected.number || ''} · ${selected.name || selected.email || ''}` : ''}
          </span>
          <Button type="button" size="sm" variant="ghost" onClick={onClear}>
            <X className="size-3" aria-hidden="true" />
            Unlink
          </Button>
        </p>
      ) : null}
    </div>
  )
}
