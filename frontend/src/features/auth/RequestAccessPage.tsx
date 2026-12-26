import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { AuthShell } from '@/components/AuthShell'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { ApiError } from '@/services/api'
import { registerRequest } from './authService'
import { registerSchema, type RegisterForm } from './schemas'

export function RequestAccessPage() {
  const [result, setResult] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const { register, handleSubmit, formState } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) })
  const onSubmit = handleSubmit(async (v) => {
    try {
      const r = await registerRequest(v)
      setResult({ kind: 'success', text: r.message })
    } catch (e) {
      setResult({ kind: 'error', text: e instanceof ApiError ? e.message : 'Unable to reach the server.' })
    }
  })
  return (
    <AuthShell title="Request access" subtitle="An administrator must approve your account before you can sign in.">
      {result && <Alert kind={result.kind}>{result.text}</Alert>}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Full name" autoComplete="name" error={formState.errors.full_name?.message} {...register('full_name')} />
        <Field label="Work email" type="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
        <Field label="Organization code" error={formState.errors.organization_code?.message} {...register('organization_code')} />
        <Field label="Password" type="password" autoComplete="new-password" error={formState.errors.password?.message} {...register('password')} />
        <Button type="submit" className="w-full" disabled={formState.isSubmitting}>Submit request</Button>
      </form>
      <Link to="/login" className="text-sm text-cyan hover:underline">Back to sign in</Link>
    </AuthShell>
  )
}
