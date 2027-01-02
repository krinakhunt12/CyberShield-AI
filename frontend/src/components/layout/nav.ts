import { CircleHelp, LayoutDashboard, Settings, Monitor, Network, Radar, ScrollText, ShieldAlert, Usb, Users, type LucideIcon } from 'lucide-react'

export interface NavItem { to: string; label: string; icon: LucideIcon; permission?: string }

/** Only destinations that exist. */
export const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  { title: 'Overview', items: [
    { to: '/', label: 'Command Center', icon: LayoutDashboard },
    { to: '/intelligence', label: 'Threat Intelligence', icon: Radar, permission: 'alerts:read' },
  ] },
  { title: 'Monitoring', items: [
    { to: '/devices', label: 'Devices', icon: Monitor, permission: 'devices:read' },
    { to: '/alerts', label: 'Security Alerts', icon: ShieldAlert, permission: 'alerts:read' },
    { to: '/network', label: 'Network Activity', icon: Network, permission: 'devices:read' },
    { to: '/usb', label: 'USB Monitoring', icon: Usb, permission: 'devices:read' },
  ] },
  { title: 'Management', items: [
    { to: '/users', label: 'User Management', icon: Users, permission: 'users:read' },
    { to: '/audit', label: 'Audit Logs', icon: ScrollText, permission: 'audit:read' },
  ] },
  { title: 'System', items: [
    { to: '/settings', label: 'Settings', icon: Settings },
    { to: '/help', label: 'Help & Documentation', icon: CircleHelp },
  ] },
]
