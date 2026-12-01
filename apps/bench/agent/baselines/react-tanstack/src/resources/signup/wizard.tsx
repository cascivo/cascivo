import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { postSignup } from './api'
import { signupSchema, stepFields, type SignupValues } from './schema'

export function SignupWizard() {
  const [step, setStep] = useState(0)
  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    shouldUnregister: false,
    defaultValues: {
      name: '',
      email: '',
      workspace: '',
      seats: Number.NaN,
      updates: false,
      acceptedTerms: false,
    },
  })
  const mutation = useMutation({ mutationFn: postSignup })

  if (mutation.isSuccess) {
    return (
      <main>
        <h1 className="text-2xl font-semibold">Signup complete</h1>
        <p>Workspace: {form.getValues('workspace').trim()}</p>
      </main>
    )
  }

  async function next() {
    if (await form.trigger([...stepFields[step as 0 | 1 | 2]])) setStep(step + 1)
  }

  const values = form.getValues()

  return (
    <Form {...form}>
      <form
        noValidate
        className="flex max-w-md flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
        }}
      >
        {step === 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-xl font-semibold">Account</h2>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input type="text" {...field} />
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
                    <Input type="text" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </section>
        )}
        {step === 1 && (
          <section className="flex flex-col gap-4">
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
          </section>
        )}
        {step === 2 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-xl font-semibold">Preferences</h2>
            <FormField
              control={form.control}
              name="updates"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center gap-2">
                    <FormControl>
                      <input
                        type="checkbox"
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
                      <input
                        type="checkbox"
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
          </section>
        )}
        {step === 3 && (
          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-semibold">Review</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt>Full name</dt>
              <dd>{values.name}</dd>
              <dt>Email</dt>
              <dd>{values.email}</dd>
              <dt>Workspace name</dt>
              <dd>{values.workspace}</dd>
              <dt>Seats</dt>
              <dd>{String(values.seats)}</dd>
              <dt>Send me product updates</dt>
              <dd>{values.updates ? 'Yes' : 'No'}</dd>
              <dt>I accept the terms</dt>
              <dd>{values.acceptedTerms ? 'Yes' : 'No'}</dd>
            </dl>
            {mutation.isError && (
              <p role="alert" className="text-sm text-red-600">
                Signup failed. Please try again.
              </p>
            )}
          </section>
        )}
        <div className="flex gap-2">
          {step > 0 && (
            <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          {step < 3 && (
            <Button type="button" onClick={() => void next()}>
              Next
            </Button>
          )}
          {step === 3 && (
            <Button
              type="button"
              disabled={mutation.isPending}
              onClick={() => {
                if (!mutation.isPending) mutation.mutate(signupSchema.parse(form.getValues()))
              }}
            >
              Submit
            </Button>
          )}
        </div>
      </form>
    </Form>
  )
}
