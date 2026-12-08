import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useStaff } from './auth/StaffAuth';
import { homeFor } from './lib/api';
import type { StaffRole } from './lib/types';
import { StaffShell } from './components/StaffShell';
import { AdminShell } from './components/AdminShell';
import Pin from './pages/Pin';
import CashierBoard from './pages/CashierBoard';
import Kitchen from './pages/Kitchen';
import Revenue from './pages/admin/Revenue';
import Stock from './pages/admin/Stock';
import Menus from './pages/admin/Menus';
import Logs from './pages/admin/Logs';
import { Loading } from './components/ui';

// Pemindai kamera cukup berat; dimuat hanya saat halaman scan dibuka.
const Scan = lazy(() => import('./pages/Scan'));

/** Guard per role. Backend tetap penentu akhir (403 ROLE_FORBIDDEN). */
function RequireRole({ roles }: { roles: StaffRole[] }) {
  const { role } = useStaff();
  if (!role) return <Navigate to="/pin" replace />;
  return roles.includes(role) ? <Outlet /> : <Navigate to={homeFor(role)} replace />;
}

function Home() {
  const { role } = useStaff();
  return <Navigate to={homeFor(role)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/pin" element={<Pin />} />
      <Route path="/" element={<Home />} />

      <Route element={<RequireRole roles={['kasir']} />}>
        <Route element={<StaffShell />}>
          <Route path="/kasir" element={<CashierBoard />} />
          <Route path="/kasir/scan" element={<Suspense fallback={<Loading />}><Scan /></Suspense>} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['dapur']} />}>
        <Route element={<StaffShell />}>
          <Route path="/dapur" element={<Kitchen />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['admin']} />}>
        <Route element={<AdminShell />}>
          <Route path="/admin" element={<Revenue />} />
          <Route path="/admin/stok" element={<Stock />} />
          <Route path="/admin/menu" element={<Menus />} />
          <Route path="/admin/log" element={<Logs />} />
          <Route path="/admin/kasir" element={<CashierBoard readOnly />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
