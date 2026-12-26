import { Link } from 'react-router-dom'
import { AuthShell } from '@/components/AuthShell'

export const UnauthorizedPage = () => (
  <AuthShell title="Access denied" subtitle="You do not have permission to view this page.">
    <Link to="/" className="text-sm text-cyan hover:underline">Return to dashboard</Link>
  </AuthShell>
)

export const NotFoundPage = () => (
  <AuthShell title="Page not found" subtitle="The page you requested does not exist.">
    <Link to="/" className="text-sm text-cyan hover:underline">Return to dashboard</Link>
  </AuthShell>
)
