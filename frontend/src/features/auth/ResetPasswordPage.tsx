import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert } from '@/components/ui/alert'
import { AuthShell } from '@/components/AuthShell'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { ApiError } from '@/services/api'
import { resetPassword } from './authService'
import { resetSchema, type ResetForm } from './schemas'

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [token] = useState(() => params.get('token') ?? '')
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<ResetForm>({ resolver: zodResolver(resetSchema) })

  // Remove the secret from the address bar/history as soon as it is captured.
  useEffect(() => {
    if (token) window.history.replaceState(null, '', window.location.pathname)
  }, [token])

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(null)
    try {
      await resetPassword(token, password)
      navigate('/login', { replace: true })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Unable to reach the server.')
    }
  })

  return (
    <AuthShell title="Reset password">
      {!token ? (
        <Alert>This reset link is missing its token. Request a new link.</Alert>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Alert>{error}</Alert>}
          <Field label="New password" type="password" autoComplete="new-password" error={formState.errors.password?.message} {...register('password')} />
          <Field label="Confirm password" type="password" autoComplete="new-password" error={formState.errors.confirm?.message} {...register('confirm')} />
          <Button type="submit" className="w-full" disabled={formState.isSubmitting}>Update password</Button>
        </form>
      )}
      <Link to="/forgot-password" className="text-sm text-cyan hover:underline">Request a new link</Link>
    </AuthShell>
  )
}
