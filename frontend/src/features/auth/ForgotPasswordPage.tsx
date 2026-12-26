import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { AuthShell } from '@/components/AuthShell'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { forgotPassword } from './authService'
import { forgotSchema, type ForgotForm } from './schemas'

export function ForgotPasswordPage() {
  const [done, setDone] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<ForgotForm>({ resolver: zodResolver(forgotSchema) })
  const onSubmit = handleSubmit(async ({ email }) => {
    try {
      setDone((await forgotPassword(email)).message)
    } catch {
      setDone('If an account exists for that email, a reset link has been sent.') // never reveal outcome
    }
  })
  return (
    <AuthShell title="Forgot password" subtitle="We'll email you a single-use reset link.">
      {done && <Alert kind="success">{done}</Alert>}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" type="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
        <Button type="submit" className="w-full" disabled={formState.isSubmitting}>Send reset link</Button>
      </form>
      <Link to="/login" className="text-sm text-cyan hover:underline">Back to sign in</Link>
    </AuthShell>
  )
}
