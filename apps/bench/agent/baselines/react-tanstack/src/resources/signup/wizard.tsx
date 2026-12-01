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

const defaults: SignupValues = {
  name: '',
  email: '',
  workspace: '',
  seats: '',
  updates: false,
  acceptedTerms: false,
}

export function SignupWizard() {
  const [step, setStep] = useState(0)
  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: defaults,
    mode: 'onSubmit',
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

  const next = async () => {
    const fields = stepFields[step]
    if (fields === undefined) return
    if (await form.trigger([...fields])) setStep(step + 1)
  }
  const submit = () => {
    if (mutation.isPending) return
    mutation.mutate(form.getValues())
  }
  const v = form.getValues()

  return (
    <Form {...form}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (step === 3) submit()
          else void next()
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
                    <Input {...field} />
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
                    <Input type="text" inputMode="email" {...field} />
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
                    <Input {...field} />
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
                    <Input type="number" {...field} />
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
                        ref={field.ref}
                        name={field.name}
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
                        ref={field.ref}
                        name={field.name}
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
            <p>Full name: {v.name}</p>
            <p>Email: {v.email}</p>
            <p>Workspace name: {v.workspace}</p>
            <p>Seats: {v.seats}</p>
            <p>Product updates: {v.updates ? 'Yes' : 'No'}</p>
            <p>Terms accepted: {v.acceptedTerms ? 'Yes' : 'No'}</p>
            {mutation.isError && <p role="alert" className="text-sm text-red-600">Signup failed. Please try again.</p>}
          </section>
        )}
        <div className="flex gap-2">
          {step > 0 && (
            <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          {step < 3 ? (
            <Button type="button" onClick={() => void next()}>
              Next
            </Button>
          ) : (
            <Button type="button" disabled={mutation.isPending} onClick={submit}>
              Submit
            </Button>
          )}
        </div>
      </form>
    </Form>
  )
}
