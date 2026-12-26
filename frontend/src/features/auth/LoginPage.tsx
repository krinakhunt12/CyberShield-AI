import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { AuthShell } from '@/components/AuthShell'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { ApiError } from '@/services/api'
import { useAuth } from '@/stores/auth'
import { login } from './authService'
import { loginSchema, type LoginForm } from './schemas'

export function LoginPage() {
  const status = useAuth((s) => s.status)
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) })

  if (status === 'authenticated') return <Navigate to={from} replace />

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setError(null)
    try {
      await login(email, password)
      navigate(from, { replace: true })
    } catch (e) {
      setError(e instanceof ApiError ? (e.status === 429 ? 'Too many attempts. Please wait a minute.' : e.message) : 'Unable to reach the server.')
    }
  })

  return (
    <AuthShell title="Sign in" subtitle="Access the security dashboard">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <Field label="Email" type="email" autoComplete="username" error={formState.errors.email?.message} {...register('email')} />
        <Field label="Password" type="password" autoComplete="current-password" error={formState.errors.password?.message} {...register('password')} />
        <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <div className="flex justify-between text-sm">
        <Link to="/forgot-password" className="text-cyan hover:underline">Forgot password?</Link>
        <Link to="/request-access" className="text-cyan hover:underline">Request access</Link>
      </div>
    </AuthShell>
  )
}
