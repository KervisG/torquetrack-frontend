import { http, HttpResponse } from 'msw'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { authenticatedSession, sessionUser } from '@/test/admin-handlers'
import { customerRow, customersBackend } from '@/test/admin-customers-handlers'
import { quoteRow, quotesBackend } from '@/test/admin-quotes-handlers'
import { server } from '@/test/msw-server'
import { renderApp } from '@/test/render-app'

function staffWith(permissions: string[]) {
  return authenticatedSession({
    ...sessionUser,
    role: { slug: 'sales', name: 'Sales', fullAccess: false },
    permissions,
  })
}

// El editor va por pasos: Customer, Vehicle, Items, Shipping & tax y Review.
// Al crear se avanza con "Next" y se guarda en el último; al editar se salta a
// cualquier paso y se guarda desde donde sea.
//
// `findByRole` sobre toda la app (barra lateral + contenido) tarda cientos de ms
// por intento y con la suite en paralelo agota el timeout; se espera con queries
// baratas (texto o etiqueta acotados por selector) y los roles se consultan después.
describe('QuoteEditorPage', () => {
  it('blocks staff without quotes.create', async () => {
    const backend = quotesBackend([])
    server.use(staffWith(['quotes.view']), ...backend.handlers)
    renderApp('/admin/quotes/new')

    expect(
      await screen.findByText('You do not have permission to create or edit quotes.'),
    ).toBeInTheDocument()
    expect(backend.calls).toEqual([])
  })

  it('creates a quote with line items and saves the customer first', async () => {
    const quotes = quotesBackend([])
    const customers = customersBackend([])
    server.use(authenticatedSession(), ...quotes.handlers, ...customers.handlers)
    renderApp('/admin/quotes/new')

    const user = userEvent.setup()
    const form = within(await screen.findByLabelText('Quote', { selector: 'form' }))
    await user.type(form.getByLabelText('Customer name'), 'Nia New')
    await user.type(form.getByLabelText('Customer email'), 'nia@example.com')
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.type(form.getByLabelText('VIN'), '1FTSW21P')
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.click(form.getByRole('button', { name: 'Add item' }))
    const line = within(form.getByRole('group', { name: 'Item 1' }))
    await user.type(line.getByLabelText('Description'), 'EGR Cooler')
    await user.type(line.getByLabelText('Part #'), 'EGR-60')
    await user.clear(line.getByLabelText('Unit price'))
    await user.type(line.getByLabelText('Unit price'), '350')
    await user.clear(line.getByLabelText('Qty'))
    await user.type(line.getByLabelText('Qty'), '2')
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.clear(form.getByLabelText('Shipping'))
    await user.type(form.getByLabelText('Shipping'), '40')
    // El tipo de tarjeta es obligatorio: crédito suma el 3% en el backend.
    await user.click(form.getByRole('button', { name: 'Next' }))
    expect(await form.findByText('Choose credit card or debit card')).toBeInTheDocument()
    await user.selectOptions(form.getByLabelText('Payment card'), 'CREDIT')
    await user.click(form.getByRole('button', { name: 'Next' }))
    // El último paso muestra lo cargado antes de guardar.
    expect(within(form.getByRole('region', { name: 'Review' })).getByText(/EGR Cooler/)).toBeInTheDocument()
    await user.click(form.getByRole('button', { name: 'Save quote' }))

    // Tras guardar se abre el detalle con los totales que calculó el backend.
    expect(await screen.findByText('Quote Q10099', { selector: 'h1, h2, h3' })).toBeInTheDocument()
    expect(within(screen.getByLabelText('Totals')).getByText('$777.00')).toBeInTheDocument()
    expect(customers.calls).toContainEqual({
      method: 'POST',
      path: '/api/admin/customers/',
      body: { id: null, name: 'Nia New', company: '', email: 'nia@example.com', phone: '' },
    })
    const saved = quotes.calls.find((call) => call.method === 'POST')
    expect(saved?.body).toMatchObject({
      id: null,
      status: 'ACTIVE',
      customerId: 'C_NEW0',
      customer: { name: 'Nia New', email: 'nia@example.com' },
      vehicle: { vin: '1FTSW21P' },
      items: [
        { title: 'EGR Cooler', partNumber: 'EGR-60', quantity: 2, unitPrice: 350, coreCharge: 0 },
      ],
      shipping: 40,
      cardType: 'CREDIT',
    })
    // El impuesto lo recalcula el backend: sin override el editor no lo manda.
    expect(saved?.body).not.toHaveProperty('tax')
    expect(saved?.body).not.toHaveProperty('taxOverride')
  })

  it('picks a saved customer by name ignoring accents and links it to the quote', async () => {
    const quotes = quotesBackend([])
    const customers = customersBackend([
      customerRow({ id: 'C_CESAR', number: 'C10007', name: 'César García', email: 'cesar@example.com',
        company: 'CG Diesel', phone: '555-0199', address1: '9 Port Rd', city: 'Miami', state: 'FL',
        zip: '33101' }),
      customerRow({ id: 'C_OTHER', number: 'C10008', name: 'Ana Ruiz', email: 'ana@example.com' }),
    ])
    server.use(authenticatedSession(), ...quotes.handlers, ...customers.handlers)
    renderApp('/admin/quotes/new')

    const user = userEvent.setup()
    const form = within(await screen.findByLabelText('Quote', { selector: 'form' }))
    await user.type(form.getByLabelText('Find existing customer'), 'garcia')
    const options = within(await form.findByRole('listbox', { name: 'Customers' })).getAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('C10007')
    await user.click(options[0])

    expect(form.getByLabelText('Customer name')).toHaveValue('César García')
    expect(form.getByLabelText('Customer email')).toHaveValue('cesar@example.com')
    expect(form.getByLabelText('Phone')).toHaveValue('555-0199')
    expect(form.getByText(/Linked to saved customer C10007/)).toBeInTheDocument()

    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.click(form.getByRole('button', { name: 'Add item' }))
    const line = within(form.getByRole('group', { name: 'Item 1' }))
    await user.type(line.getByLabelText('Description'), 'EGR Cooler')
    await user.clear(line.getByLabelText('Unit price'))
    await user.type(line.getByLabelText('Unit price'), '350')
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.selectOptions(form.getByLabelText('Payment card'), 'DEBIT')
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.click(form.getByRole('button', { name: 'Save quote' }))

    expect(await screen.findByText('Quote Q10099', { selector: 'h1, h2, h3' })).toBeInTheDocument()
    expect(customers.calls).toContainEqual(
      expect.objectContaining({ method: 'POST', path: '/api/admin/customers/',
        body: expect.objectContaining({ id: 'C_CESAR', name: 'César García' }) }),
    )
    const saved = quotes.calls.find((call) => call.method === 'POST')
    expect(saved?.body).toMatchObject({
      customerId: 'C_CESAR',
      shippingAddress: { address1: '9 Port Rd', city: 'Miami', state: 'FL', zip: '33101' },
    })
  })

  it('keeps the quote customer as a snapshot without customers.edit', async () => {
    const quotes = quotesBackend([])
    server.use(staffWith(['quotes.view', 'quotes.create']), ...quotes.handlers)
    renderApp('/admin/quotes/new')

    const user = userEvent.setup()
    const form = within(await screen.findByLabelText('Quote', { selector: 'form' }))
    await user.type(form.getByLabelText('Customer name'), 'Walk In')
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.click(form.getByRole('button', { name: 'Add item' }))
    await user.type(
      within(form.getByRole('group', { name: 'Item 1' })).getByLabelText('Description'),
      'Glow plug',
    )
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.selectOptions(form.getByLabelText('Payment card'), 'DEBIT')
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.click(form.getByRole('button', { name: 'Save quote' }))

    expect(await screen.findByText('Quote Q10099', { selector: 'h1, h2, h3' })).toBeInTheDocument()
    expect(quotes.calls.find((call) => call.method === 'POST')?.body).toMatchObject({
      customerId: null,
      customer: { name: 'Walk In' },
    })
  })

  it('requires a customer name and at least one item', async () => {
    const quotes = quotesBackend([])
    server.use(authenticatedSession(), ...quotes.handlers)
    renderApp('/admin/quotes/new')

    const user = userEvent.setup()
    const form = within(await screen.findByLabelText('Quote', { selector: 'form' }))
    // Cada paso valida lo suyo y no deja avanzar hasta corregirlo.
    await user.click(form.getByRole('button', { name: 'Next' }))
    expect(await form.findByText('Customer name is required')).toBeInTheDocument()
    expect(form.queryByRole('button', { name: 'Save quote' })).not.toBeInTheDocument()

    await user.type(form.getByLabelText('Customer name'), 'Nia New')
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.click(form.getByRole('button', { name: 'Next' }))
    await user.click(form.getByRole('button', { name: 'Next' }))

    expect(await form.findByText('Add at least one item')).toBeInTheDocument()
    expect(form.getByRole('button', { name: 'Add item' })).toBeInTheDocument()
    expect(quotes.calls.filter((call) => call.method === 'POST')).toEqual([])
  })

  it('edits an existing quote and keeps its customer link', async () => {
    const quotes = quotesBackend([quoteRow({})])
    const customers = customersBackend([])
    server.use(authenticatedSession(), ...quotes.handlers, ...customers.handlers)
    renderApp('/admin/quotes/QID1/edit')

    const user = userEvent.setup()
    const form = within(await screen.findByLabelText('Quote', { selector: 'form' }))
    expect(form.getByLabelText('Customer name')).toHaveValue('Pat Fleet')
    await user.click(form.getByRole('button', { name: /Items/ }))
    const line = within(form.getByRole('group', { name: 'Item 1' }))
    expect(line.getByLabelText('Description')).toHaveValue('HX35 Turbocharger')
    await user.click(form.getByRole('button', { name: /Shipping & tax/ }))
    await user.selectOptions(form.getByLabelText('Status'), 'CONTACTED')
    await user.clear(form.getByLabelText('Memo'))
    await user.type(form.getByLabelText('Memo'), 'Customer approved')
    await user.click(form.getByRole('button', { name: 'Save quote' }))

    expect(await screen.findByText('Quote Q10001', { selector: 'h1, h2, h3' })).toBeInTheDocument()
    expect(customers.calls).toContainEqual(
      expect.objectContaining({ body: expect.objectContaining({ id: 'C_PAT' }) }),
    )
    expect(quotes.calls.find((call) => call.method === 'POST')?.body).toMatchObject({
      id: 'QID1',
      status: 'CONTACTED',
      memo: 'Customer approved',
      items: [{ productId: 'cummins-hx35', title: 'HX35 Turbocharger', quantity: 1 }],
    })
  })

  it('shows the save error', async () => {
    const quotes = quotesBackend([quoteRow({})])
    server.use(
      staffWith(['quotes.view', 'quotes.create']),
      http.post('/api/admin/quotes/', () =>
        HttpResponse.json({ error: 'Quote not found' }, { status: 404 }),
      ),
      ...quotes.handlers,
    )
    renderApp('/admin/quotes/QID1/edit')

    const user = userEvent.setup()
    const form = within(await screen.findByLabelText('Quote', { selector: 'form' }))
    await user.click(form.getByRole('button', { name: 'Save quote' }))

    expect(await form.findByText('Quote not found')).toBeInTheDocument()
  })
})
