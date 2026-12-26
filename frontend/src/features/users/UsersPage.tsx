import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { api, ApiError } from '@/services/api'
import { useAuth } from '@/stores/auth'
import type { Page, User, UserStatus } from '@/types/api'

const STATUSES: (UserStatus | '')[] = ['', 'pending', 'active', 'inactive', 'rejected']

export function UsersPage() {
  const me = useAuth((s) => s.user)
  const qc = useQueryClient()
  const [status, setStatus] = useState<UserStatus | ''>('pending')
  const [page, setPage] = useState(1)

  const users = useQuery({
    queryKey: ['users', status, page],
    queryFn: () => api<Page<User>>(`/users?page=${page}&page_size=10${status ? `&status=${status}` : ''}`),
  })
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' | 'activate' | 'deactivate' }) =>
      api<User>(`/users/${id}/${action}`, { method: 'POST', body: action === 'approve' ? { role: 'employee' } : undefined }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
  const canManage = me?.permissions.includes('users:manage')

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Users</h1>
        <label className="flex items-center gap-2 text-sm">
          Status
          <select value={status} onChange={(e) => { setStatus(e.target.value as UserStatus | ''); setPage(1) }} className="h-9 rounded-lg border border-border bg-card px-2">
            {STATUSES.map((s) => <option key={s} value={s}>{s || 'all'}</option>)}
          </select>
        </label>
      </div>
      {act.error && <Alert>{act.error instanceof ApiError ? act.error.message : 'Action failed.'}</Alert>}
      <Card className="overflow-x-auto p-0">
        {users.isPending ? <p className="p-6 text-muted" role="status">Loading users…</p>
          : users.isError ? <div className="p-6"><Alert>Could not load users.</Alert></div>
          : users.data.items.length === 0 ? <p className="p-6 text-muted">No users match this filter.</p>
          : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-muted"><tr>
                <th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Role</th><th className="p-3">Status</th>{canManage && <th className="p-3">Actions</th>}
              </tr></thead>
              <tbody>
                {users.data.items.map((u) => (
                  <tr key={u.id} className="border-b border-border last:border-0">
                    <td className="p-3">{u.full_name}</td><td className="p-3">{u.email}</td>
                    <td className="p-3">{u.role ?? '—'}</td><td className="p-3">{u.status}</td>
                    {canManage && (
                      <td className="flex gap-2 p-3">
                        {u.status === 'pending' && (<>
                          <Button size="sm" onClick={() => act.mutate({ id: u.id, action: 'approve' })}>Approve</Button>
                          <Button size="sm" variant="outline" onClick={() => act.mutate({ id: u.id, action: 'reject' })}>Reject</Button>
                        </>)}
                        {u.status === 'active' && u.id !== me?.id && <Button size="sm" variant="danger" onClick={() => act.mutate({ id: u.id, action: 'deactivate' })}>Deactivate</Button>}
                        {u.status === 'inactive' && <Button size="sm" variant="outline" onClick={() => act.mutate({ id: u.id, action: 'activate' })}>Activate</Button>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </Card>
      {users.data && users.data.total > users.data.page_size && (
        <div className="flex items-center gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span>Page {page} of {Math.ceil(users.data.total / users.data.page_size)}</span>
          <Button size="sm" variant="outline" disabled={page * users.data.page_size >= users.data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  )
}
