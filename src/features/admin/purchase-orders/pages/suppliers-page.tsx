import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, Pencil, Phone, Plus, Trash2, Truck, User } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'

import { EmptyState } from '@/components/empty-state'
import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/app-shell/page-header'
import { STACKED_TABLE } from '@/components/stacked-table'
import { useApiFieldError } from '@/components/use-api-field-error'
import { Button } from '@/components/ui/button'
import { PermissionNotice } from '@/features/admin/auth/components/permission-notice'
import { useAdminPermissions } from '@/features/admin/auth/hooks/use-admin-permissions'
import { supplierSchema, type SupplierValues } from '@/lib/validators/purchase-order'
import { cn } from '@/lib/utils'

import { createSupplier, deleteSupplier, listSuppliers, updateSupplier } from '../api'
import { purchaseOrderKeys } from '../query-keys'
import type { Supplier } from '../types'

const EMPTY_SUPPLIER: SupplierValues = { name: '', email: '', phone: '', contactName: '' }

// Lista de proveedores guardados: al armar una orden de compra se eligen por
// nombre y completan email y teléfono.
export function SuppliersPage() {
  const { can } = useAdminPermissions()
  const allowed = can('purchase_orders.view')
  const canManage = can('purchase_orders.manage')
  const queryClient = useQueryClient()
  // `null`: sin formulario; `'new'`: alta; un proveedor: edición.
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const suppliers = useQuery({
    queryKey: purchaseOrderKeys.suppliers(),
    queryFn: listSuppliers,
    enabled: allowed,
  })
  const remove = useMutation({
    mutationFn: (supplier: Supplier) => deleteSupplier(supplier.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.all }),
  })

  if (!allowed) {
    return (
      <PermissionNotice title="Suppliers" message="You do not have permission to view suppliers." />
    )
  }

  function confirmDelete(supplier: Supplier) {
    if (window.confirm(`Delete ${supplier.name}? Purchase orders already made keep their details.`)) {
      remove.mutate(supplier)
    }
  }

  const addButton =
    canManage && editing === null ? (
      <Button onClick={() => setEditing('new')}>
        <Plus className="size-4" aria-hidden="true" />
        Add supplier
      </Button>
    ) : null
  const all = suppliers.data ?? []

  return (
    <section className="space-y-6">
      <PageHeader
        title="Suppliers"
        description="Pick a saved supplier on a purchase order to fill in its email and phone."
        actions={addButton}
      />
      {editing !== null ? (
        <SupplierForm
          key={editing === 'new' ? 'new' : editing.id}
          supplier={editing === 'new' ? undefined : editing}
          onDone={() => setEditing(null)}
        />
      ) : null}
      <FormError error={remove.error} />
      {suppliers.isPending ? (
        <p className="text-sm text-muted-foreground">Loading suppliers…</p>
      ) : suppliers.error ? (
        <FormError error={suppliers.error} />
      ) : !all.length ? (
        <EmptyState
          icon={Truck}
          title="No suppliers yet"
          description="Save the suppliers you buy from to send them purchase orders in a click."
          action={addButton}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-foreground/15 bg-background">
          <table aria-label="Suppliers" className={cn('w-full text-left text-sm', STACKED_TABLE)}>
            <thead className="border-b text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                {canManage ? <th className="px-4 py-3" aria-label="Actions" /> : null}
              </tr>
            </thead>
            <tbody>
              {all.map((supplier) => (
                <tr key={supplier.id} className="border-b border-border/60 last:border-0">
                  <td data-label="Name" className="px-4 py-3 font-medium">{supplier.name}</td>
                  <td data-label="Contact" className="px-4 py-3">{supplier.contactName || '—'}</td>
                  <td data-label="Email" className="px-4 py-3">{supplier.email || '—'}</td>
                  <td data-label="Phone" className="px-4 py-3">{supplier.phone || '—'}</td>
                  {canManage ? (
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Edit ${supplier.name}`}
                          onClick={() => setEditing(supplier)}
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${supplier.name}`}
                          disabled={remove.isPending}
                          onClick={() => confirmDelete(supplier)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function SupplierForm({ supplier, onDone }: { supplier?: Supplier; onDone: () => void }) {
  const queryClient = useQueryClient()
  const form = useForm<SupplierValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: supplier
      ? {
          name: supplier.name,
          email: supplier.email,
          phone: supplier.phone,
          contactName: supplier.contactName,
        }
      : EMPTY_SUPPLIER,
  })
  const save = useMutation({
    mutationFn: (values: SupplierValues) =>
      supplier ? updateSupplier(supplier.id, values) : createSupplier(values),
    onSuccess: async () => {
      // Invalida también las sugerencias del formulario de la orden de compra.
      await queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.all })
      onDone()
    },
  })
  const generalError = useApiFieldError(form, save.error)
  const { errors } = form.formState

  return (
    <form
      aria-label={supplier ? `Edit ${supplier.name}` : 'New supplier'}
      noValidate
      className="space-y-4 rounded-lg border border-foreground/15 bg-background p-4"
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
    >
      <h2 className="text-base font-semibold">{supplier ? 'Edit supplier' : 'New supplier'}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField
          id="supplier-name"
          label="Name"
          aria-required
          leading={<Truck />}
          error={errors.name?.message}
          {...form.register('name')}
        />
        <FormField
          id="supplier-contact"
          label="Contact"
          leading={<User />}
          {...form.register('contactName')}
        />
        <FormField
          id="supplier-email"
          label="Email"
          type="email"
          leading={<Mail />}
          hint={<p className="text-xs text-muted-foreground">Purchase orders are emailed here.</p>}
          error={errors.email?.message}
          {...form.register('email')}
        />
        <FormField
          id="supplier-phone"
          label="Phone"
          type="tel"
          leading={<Phone />}
          {...form.register('phone')}
        />
      </div>
      {generalError ? (
        <p role="alert" className="text-sm text-destructive">
          {generalError}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save supplier'}
        </Button>
      </div>
    </form>
  )
}
