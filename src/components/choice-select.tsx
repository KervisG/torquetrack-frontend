import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type ChoiceOption = {
  value: string
  label: string
  // Clase del punto de color junto a la etiqueta (por ejemplo `bg-emerald-500`).
  dot?: string
}

type ChoiceSelectProps = {
  id: string
  label: string
  value: string
  options: ReadonlyArray<ChoiceOption>
  onChange: (value: string) => void
  error?: string
  className?: string
}

// Select de shadcn (Radix) con etiqueta: lista flotante con la opción marcada,
// teclado y un punto de color opcional por opción. Se conecta a
// react-hook-form con `Controller`, porque no es un `<select>` nativo.
export function ChoiceSelect({ id, label, value, options, onChange, error, className }: ChoiceSelectProps) {
  const errorId = error ? `${id}-error` : undefined
  return (
    <div className={cn('space-y-2', className)}>
      {/* block: mismo alto que una etiqueta de FormField con labelClassName="block". */}
      <Label htmlFor={id} className="block">
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={cn(error && 'border-destructive')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <span className="flex items-center gap-2">
                {option.dot ? (
                  <span aria-hidden="true" className={cn('size-2 rounded-full', option.dot)} />
                ) : null}
                {option.label}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
