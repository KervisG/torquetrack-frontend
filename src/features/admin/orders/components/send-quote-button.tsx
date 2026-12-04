import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { FormError } from '@/components/form-error'
import { Button } from '@/components/ui/button'
import { listQuotes, sendQuote } from '@/features/admin/quotes/api'
import { adminQuoteKeys } from '@/features/admin/quotes/query-keys'

// La orden solo guarda el número de su cotización: el id sale del listado de
// cotizaciones (y de su cache). Reenvía la cotización original, igual que
// "Send to customer" en el detalle de la cotización.
export function SendQuoteButton({ quoteNumber }: { quoteNumber: string }) {
  const queryClient = useQueryClient()
  const quotes = useQuery({ queryKey: adminQuoteKeys.list(), queryFn: listQuotes })
  const quote = quotes.data?.find((row) => row.number === quoteNumber)
  const send = useMutation({
    mutationFn: (id: string) => sendQuote(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminQuoteKeys.all }),
  })

  if (!quote?.customer.email) return null

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" size="sm" disabled={send.isPending} onClick={() => send.mutate(quote.id)}>
        {send.isPending ? 'Sending…' : `Send quote ${quote.number}`}
      </Button>
      <FormError error={send.error} />
      {send.isSuccess ? (
        <p className="text-sm text-muted-foreground">Quote emailed to {quote.customer.email}.</p>
      ) : null}
    </div>
  )
}
