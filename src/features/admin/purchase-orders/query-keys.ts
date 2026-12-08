export const purchaseOrderKeys = {
  all: ['admin-purchase-orders'] as const,
  list: () => [...purchaseOrderKeys.all, 'list'] as const,
  detail: (id: string) => [...purchaseOrderKeys.all, 'detail', id] as const,
  suggestions: () => [...purchaseOrderKeys.all, 'suggestions'] as const,
  suppliers: () => [...purchaseOrderKeys.all, 'suppliers'] as const,
}
