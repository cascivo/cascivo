import { Slot } from '@radix-ui/react-slot'
import {
  Controller,
  FormProvider,
  useFormContext,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form'
import { createContext, useContext, useId, type HTMLAttributes, type ComponentProps } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export const Form = FormProvider

const FieldContext = createContext<{ name: string } | null>(null)
const ItemContext = createContext<{ id: string } | null>(null)

export function FormField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(props: ControllerProps<TFieldValues, TName>) {
  return (
    <FieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FieldContext.Provider>
  )
}

function useFormField() {
  const field = useContext(FieldContext)
  const item = useContext(ItemContext)
  const { getFieldState, formState } = useFormContext()
  if (field === null || item === null)
    throw new Error('Form parts must sit inside FormField and FormItem')
  const state = getFieldState(field.name, formState)
  return {
    ...state,
    name: field.name,
    controlId: `${item.id}-control`,
    messageId: `${item.id}-message`,
  }
}

export function FormItem({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  const id = useId()
  return (
    <ItemContext.Provider value={{ id }}>
      <div className={cn('flex flex-col gap-2', className)} {...props} />
    </ItemContext.Provider>
  )
}

export function FormLabel(props: ComponentProps<typeof Label>) {
  const { controlId } = useFormField()
  return <Label htmlFor={controlId} {...props} />
}

export function FormControl(props: ComponentProps<typeof Slot>) {
  const { error, controlId, messageId } = useFormField()
  return (
    <Slot
      id={controlId}
      aria-invalid={error !== undefined}
      aria-describedby={error === undefined ? undefined : messageId}
      {...props}
    />
  )
}

export function FormMessage({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  const { error, messageId } = useFormField()
  const body = error?.message
  if (body === undefined) return null
  return (
    <p id={messageId} role="alert" className={cn('text-sm text-red-600', className)} {...props}>
      {body}
    </p>
  )
}
