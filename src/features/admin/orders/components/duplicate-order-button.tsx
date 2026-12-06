import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import { FormError } from '@/components/form-error'
import { Button } from '@/components/ui/button'

import { duplicateOrder } from '../api'
import { adminOrderKeys } from '../query-keys'

// Copia el pedido en uno nuevo sin cobrar y abre la copia, donde se editan las
// piezas con "Edit order". Sirve también con pedidos cancelados o reembolsados.
export function DuplicateOrderButton({ orderId }: { orderId: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const duplicate = useMutation({
    mutationFn: () => duplicateOrder(orderId),
    onSuccess: async ({ order }) => {
      // El detalle sale del listado: hay que recargarlo antes de abrir la copia.
      await queryClient.invalidateQueries({ queryKey: adminOrderKeys.all })
      navigate(`/admin/orders/${encodeURIComponent(order.id)}`)
    },
  })

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={duplicate.isPending}
        onClick={() => duplicate.mutate()}
      >
        {duplicate.isPending ? 'Duplicating…' : 'Duplicate order'}
      </Button>
      <FormError error={duplicate.error} />
    </div>
  )
}
