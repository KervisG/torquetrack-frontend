import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Send } from 'lucide-react'

import { FormError } from '@/components/form-error'
import { Button } from '@/components/ui/button'

import { createPaymentLink } from '../api'
import { adminOrderKeys } from '../query-keys'

// Le manda al cliente el pedido tal como está: el correo del link de pago
// lleva las piezas, el total y el PDF del pedido. Es el mismo envío que
// "Create payment link" de la pestaña Payment.
export function SendToCustomerButton({ orderId, email }: { orderId: string; email: string }) {
  const queryClient = useQueryClient()
  const send = useMutation({
    mutationFn: () => createPaymentLink(orderId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminOrderKeys.all }),
  })

  return (
    <div className="flex max-w-xs flex-col items-end gap-1 text-right">
      <Button
        type="button"
        size="sm"
        disabled={send.isPending || !email}
        title={email ? `Email the order and payment link to ${email}` : 'This order has no customer email'}
        onClick={() => send.mutate()}
      >
        <Send className="size-4" aria-hidden="true" />
        {send.isPending ? 'Sending…' : 'Send to customer'}
      </Button>
      <FormError error={send.error} />
      {send.data ? (
        <p className="text-sm text-muted-foreground">
          {send.data.emailed ? (
            `Order and payment link emailed to ${email}.`
          ) : (
            <>
              The email could not be sent.{' '}
              <a
                href={send.data.url}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline underline-offset-4"
              >
                Copy the payment link
              </a>{' '}
              and share it.
            </>
          )}
        </p>
      ) : null}
    </div>
  )
}
