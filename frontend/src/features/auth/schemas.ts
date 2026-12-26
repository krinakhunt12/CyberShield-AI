import { z } from 'zod'

// Client-side mirror of the server password policy (the server remains the authority).
export const passwordSchema = z
  .string()
  .min(12, 'Use at least 12 characters')
  .max(128, 'Use at most 128 characters')
  .refine((p) => [/[a-z]/, /[A-Z]/, /\d/, /[^\w\s]/].filter((r) => r.test(p)).length >= 3, 'Use at least three of: lowercase, uppercase, digits, symbols')

export const loginSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
})
export type LoginForm = z.infer<typeof loginSchema>

export const registerSchema = z.object({
  full_name: z.string().min(2, 'Enter your full name').max(120),
  email: z.email('Enter a valid email'),
  organization_code: z.string().min(2, 'Enter your organization code').max(40),
  password: passwordSchema,
})
export type RegisterForm = z.infer<typeof registerSchema>

export const forgotSchema = z.object({ email: z.email('Enter a valid email') })
export type ForgotForm = z.infer<typeof forgotSchema>

export const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] })
export type ResetForm = z.infer<typeof resetSchema>
