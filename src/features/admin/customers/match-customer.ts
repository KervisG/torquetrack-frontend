import type { AdminCustomer } from './types'

// Minúsculas y sin acentos: "garcia" encuentra a "García".
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
}

// Un solo criterio para la página de clientes y el buscador de la cotización:
// nombre, empresa, email, teléfono o número de cliente.
export function matchesCustomerSearch(customer: AdminCustomer, search: string): boolean {
  const needle = normalizeSearch(search)
  if (!needle) return true
  return [customer.name, customer.company, customer.email, customer.phone, customer.number]
    .filter(Boolean)
    .some((value) => normalizeSearch(String(value)).includes(needle))
}
