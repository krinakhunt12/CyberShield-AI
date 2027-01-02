import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { api } from '@/services/api'
import type { DeviceDetail } from '@/types/api'
import { NAV_GROUPS } from './nav'

export function Breadcrumbs() {
  const { pathname } = useLocation()
  const [, section = '', id] = pathname.split('/')
  const item = NAV_GROUPS.flatMap((g) => g.items).find((n) => n.to === `/${section}`)
  // Reads the device page's own cache entry; enabled:false means this never triggers a request.
  const device = useQuery({ queryKey: ['device', id], queryFn: () => api<DeviceDetail>(`/devices/${id}`), enabled: false })
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-sm">
        <li className="hidden text-faint sm:block">CyberShield</li>
        <li className="hidden text-faint sm:block" aria-hidden><ChevronRight size={14} /></li>
        <li className="truncate font-medium">{id && item ? <Link to={item.to} className="text-muted hover:text-fg">{item.label}</Link> : <span aria-current="page">{item?.label ?? 'Page'}</span>}</li>
        {id && <><li className="text-faint" aria-hidden><ChevronRight size={14} /></li><li className="truncate font-medium" aria-current="page">{device.data?.device.hostname ?? 'Device'}</li></>}
      </ol>
    </nav>
  )
}
