import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { BarChart3, Boxes, ClipboardList, Flame, LayoutDashboard, LogOut, Moon, Settings, Sun, Truck, Users } from 'lucide-react';
import { useStore } from '@/store';
import type { Role } from '@/types';

const NAV: { to: string; label: string; icon: typeof Users; roles: Role[] }[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'operator', 'delivery'] },
  { to: '/customers', label: 'Customers', icon: Users, roles: ['admin', 'operator'] },
  { to: '/bookings', label: 'Bookings', icon: ClipboardList, roles: ['admin', 'operator', 'delivery'] },
  { to: '/deliveries', label: 'Delivery trips', icon: Truck, roles: ['admin', 'operator', 'delivery'] },
  { to: '/inventory', label: 'Stock', icon: Boxes, roles: ['admin', 'operator'] },
  { to: '/insights', label: 'Insights', icon: BarChart3, roles: ['admin'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
];

export default function Layout() {
  const user = useStore((s) => s.user)!;
  const agency = useStore((s) => s.settings.name);
  const dark = useStore((s) => s.dark);
  const toggleDark = useStore((s) => s.toggleDark);
  const logout = useStore((s) => s.logout);
  const nav = useNavigate();

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-slate-200 bg-white md:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 px-4 py-4">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">
            <Flame size={18} />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">{agency}</div>
            <div className="text-[11px] text-slate-500">Bharat Gas distributor</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-2">
          {NAV.filter((n) => n.roles.includes(user.role)).map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm',
                  isActive ? 'bg-brand-50 font-medium text-brand-700 dark:bg-brand-900/30 dark:text-brand-300' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                )
              }
            >
              <n.icon size={17} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-3 text-sm dark:border-slate-800">
          <div className="font-medium">{user.name}</div>
          <div className="text-xs capitalize text-slate-500">{user.role}</div>
          <div className="mt-2 flex gap-1">
            <button className="btn-ghost px-2 py-1" onClick={toggleDark} aria-label="Toggle dark mode">
              {dark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              className="btn-ghost flex-1 px-2 py-1"
              onClick={() => {
                logout();
                nav('/login');
              }}
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* small screens: delivery staff mostly use phones */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2 py-2 md:hidden dark:border-slate-800 dark:bg-slate-900">
          {NAV.filter((n) => n.roles.includes(user.role)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => clsx('whitespace-nowrap rounded-md px-3 py-1.5 text-sm', isActive ? 'bg-brand-600 text-white' : 'text-slate-600')}>
              {n.label}
            </NavLink>
          ))}
        </div>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
