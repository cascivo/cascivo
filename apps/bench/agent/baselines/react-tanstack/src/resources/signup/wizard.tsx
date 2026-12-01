import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { postSignup } from './api'
import { signupSchema, stepFields, type SignupValues } from './schema'

const lastInputStep = stepFields.length - 1

export function SignupWizard() {
  const [step, setStep] = useState(0)
  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', workspace: '', seats: NaN, updates: false, acceptedTerms: false },
  })
  const mutation = useMutation({ mutationFn: postSignup })

  if (mutation.isSuccess) {
    return (
      <section>
        <h1 className="text-2xl font-semibold">Signup complete</h1>
        <p>Signup complete: workspace {form.getValues('workspace').trim()} is ready.</p>
      </section>
    )
  }

  const next = async () => {
    const fields = stepFields[step]
    if (fields === undefined) return
    if (await form.trigger([...fields])) setStep(step + 1)
  }
  const submit = form.handleSubmit((values) => {
    if (!mutation.isPending) mutation.mutate(values)
  })
  const values = form.getValues()

  return (
    <Form {...form}>
      <form noValidate onSubmit={(e) => e.preventDefault()} className="flex max-w-md flex-col gap-4">
        {step === 0 && (
          <>
            <h2 className="text-xl font-semibold">Account</h2>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input type="text" autoComplete="name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input type="text" inputMode="email" autoComplete="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </>
        )}
        {step === 1 && (
          <>
            <h2 className="text-xl font-semibold">Workspace</h2>
            <FormField
              control={form.control}
              name="workspace"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Workspace name</FormLabel>
                  <FormControl>
                    <Input type="text" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="seats"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Seats</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      name={field.name}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={Number.isNaN(field.value) ? '' : field.value}
                      onChange={(e) => field.onChange(e.target.valueAsNumber)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="text-xl font-semibold">Preferences</h2>
            <FormField
              control={form.control}
              name="updates"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center gap-2">
                    <FormControl>
                      <Input
                        type="checkbox"
                        className="h-4 w-4"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        checked={field.value}
                        onChange={(e) => field.onChange(e.target.checked)}
                      />
                    </FormControl>
                    <FormLabel>Send me product updates</FormLabel>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="acceptedTerms"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center gap-2">
                    <FormControl>
                      <Input
                        type="checkbox"
                        className="h-4 w-4"
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        checked={field.value}
                        onChange={(e) => field.onChange(e.target.checked)}
                      />
                    </FormControl>
                    <FormLabel>I accept the terms</FormLabel>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          </>
        )}
        {step === lastInputStep + 1 && (
          <>
            <h2 className="text-xl font-semibold">Review</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt>Full name</dt>
              <dd>{values.name}</dd>
              <dt>Email</dt>
              <dd>{values.email}</dd>
              <dt>Workspace name</dt>
              <dd>{values.workspace}</dd>
              <dt>Seats</dt>
              <dd>{values.seats}</dd>
              <dt>Send me product updates</dt>
              <dd>{values.updates ? 'Yes' : 'No'}</dd>
              <dt>I accept the terms</dt>
              <dd>{values.acceptedTerms ? 'Yes' : 'No'}</dd>
            </dl>
            {mutation.isError && <p role="alert" className="text-sm text-red-600">Signup failed. Please try again.</p>}
          </>
        )}
        <div className="flex gap-2">
          {step > 0 && (
            <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          {step <= lastInputStep ? (
            <Button type="button" onClick={() => void next()}>
              Next
            </Button>
          ) : (
            <Button type="button" disabled={mutation.isPending} onClick={() => void submit()}>
              Submit
            </Button>
          )}
        </div>
      </form>
    </Form>
  )
}
