import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useStore } from '@/store';
import Layout from '@/components/Layout';
import LoginPage from '@/pages/LoginPage';
import type { Role } from '@/types';

const Dashboard = lazy(() => import('@/pages/DashboardPage'));
const Customers = lazy(() => import('@/pages/CustomersPage'));
const Bookings = lazy(() => import('@/pages/BookingsPage'));
const Deliveries = lazy(() => import('@/pages/DeliveriesPage'));
const Inventory = lazy(() => import('@/pages/InventoryPage'));
const Insights = lazy(() => import('@/pages/InsightsPage'));
const Settings = lazy(() => import('@/pages/SettingsPage'));

function Guard({ roles, children }: { roles?: Role[]; children: JSX.Element }) {
  const user = useStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const dark = useStore((s) => s.dark);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <Guard>
            <Layout />
          </Guard>
        }
      >
        <Route index element={<Lazy el={<Dashboard />} />} />
        <Route path="customers" element={<Guard roles={['admin', 'operator']}><Lazy el={<Customers />} /></Guard>} />
        <Route path="bookings" element={<Lazy el={<Bookings />} />} />
        <Route path="deliveries" element={<Lazy el={<Deliveries />} />} />
        <Route path="inventory" element={<Guard roles={['admin', 'operator']}><Lazy el={<Inventory />} /></Guard>} />
        <Route path="insights" element={<Guard roles={['admin']}><Lazy el={<Insights />} /></Guard>} />
        <Route path="settings" element={<Guard roles={['admin']}><Lazy el={<Settings />} /></Guard>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function Lazy({ el }: { el: JSX.Element }) {
  return <Suspense fallback={<div className="p-8 text-sm text-slate-400">Loading...</div>}>{el}</Suspense>;
}
