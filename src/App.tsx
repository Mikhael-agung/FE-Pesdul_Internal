import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useStaff } from './auth/StaffAuth';
import { homeFor, loginPath } from './lib/session';
import type { StaffRole } from './lib/types';
import { StaffShell } from './components/StaffShell';
import { AdminShell, RequireBranch } from './components/AdminShell';
import Login from './pages/Login';
import NewPin from './pages/NewPin';
import VerifyEmail from './pages/VerifyEmail';
import CashierBoard from './pages/CashierBoard';
import OfflineCashier from './pages/OfflineCashier';
import Kitchen from './pages/Kitchen';
import { AllStocks, AllTables, AllWaitlists } from './pages/admin/AllBranches';
import Reports from './pages/admin/Reports';
import Stock from './pages/admin/Stock';
import Menus from './pages/admin/Menus';
import Addons from './pages/admin/Addons';
import Promos from './pages/admin/Promos';
import Employees from './pages/admin/Employees';
import Logs from './pages/admin/Logs';
import Branches from './pages/admin/Branches';
import CompanyProfile from './pages/admin/CompanyProfile';
import Tables from './pages/admin/Tables';
import Account from './pages/Account';
import Register from './pages/Register';
import SwitchCompany from './pages/SwitchCompany';
import Transactions from './pages/Transactions';
import Waitlist from './pages/Waitlist';
import { OFFLINE_PATH } from './components/ConnectionBanner';
import { useBrandTheme } from './hooks/useBrandTheme';
import { useIsDown } from './lib/connection';
import { useLanguage } from './lib/language';
import { Loading } from './components/ui';

// Pemindai kamera cukup berat; dimuat hanya saat halaman scan dibuka.
const Scan = lazy(() => import('./pages/Scan'));
// Hanya untuk pengunjung yang belum login, jadi tidak membebani perangkat karyawan.
const Landing = lazy(() => import('./pages/Landing'));
const Simulation = lazy(() => import('./pages/Simulation'));

/** Guard per role. Backend tetap penentu akhir (403 ROLE_FORBIDDEN). */
function RequireRole({ roles }: { roles: StaffRole[] }) {
  const { staff } = useStaff();
  if (!staff) return <Navigate to={loginPath()} replace />;
  if (staff.must_change_pin) return <Navigate to="/pin-baru" replace />;
  if (staff.email_to_verify) return <Navigate to="/verifikasi-email" replace />;
  return roles.includes(staff.role) ? <Outlet /> : <Navigate to={homeFor(staff.role)} replace />;
}

/** Kasir pindah sendiri ke mode darurat. Kembalinya lewat tombol, supaya pesanan yang sedang disusun tidak terpotong. */
function UnlessDown() {
  return useIsDown() ? <Navigate to={OFFLINE_PATH} replace /> : <Outlet />;
}

/** Alamat lama yang tersimpan di perangkat karyawan tetap menuju login, bukan halaman depan. */
function UnknownAddress() {
  const { staff } = useStaff();
  return <Navigate to={staff ? homeFor(staff.role) : loginPath()} replace />;
}

function Home() {
  const { staff } = useStaff();
  if (staff) return <Navigate to={homeFor(staff.role)} replace />;
  return <Suspense fallback={<Loading />}><Landing /></Suspense>;
}

export default function App() {
  const { staff } = useStaff();
  useLanguage(); // semua halaman digambar ulang saat bahasanya diganti
  useBrandTheme(staff?.company?.primary_color);
  return (
    <Routes>
      <Route path="/:slug/login" element={<Login />} />
      <Route path="/daftar" element={<Register />} />
      <Route path="/ganti-usaha" element={<SwitchCompany />} />
      <Route path="/pin-baru" element={<NewPin />} />
      <Route path="/verifikasi-email" element={<VerifyEmail />} />
      <Route path="/" element={<Home />} />
      <Route path="/simulasi" element={<Suspense fallback={<Loading />}><Simulation /></Suspense>} />

      <Route element={<RequireRole roles={['kasir']} />}>
        <Route element={<UnlessDown />}>
          <Route element={<StaffShell />}>
            <Route path="/kasir" element={<CashierBoard />} />
            <Route path="/kasir/scan" element={<Suspense fallback={<Loading />}><Scan /></Suspense>} />
            <Route path="/kasir/transaksi" element={<Transactions />} />
            <Route path="/antrean" element={<Waitlist />} />
          </Route>
        </Route>
        <Route path={OFFLINE_PATH} element={<OfflineCashier />} />
      </Route>

      <Route element={<RequireRole roles={['dapur']} />}>
        <Route element={<StaffShell />}>
          <Route path="/dapur" element={<Kitchen />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['kasir', 'dapur']} />}>
        <Route element={<StaffShell />}>
          <Route path="/akun" element={<Account />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['admin', 'super_admin']} />}>
        <Route element={<AdminShell />}>
          <Route path="/admin" element={<Reports />} />
          <Route path="/admin/stok" element={<RequireBranch all={<AllStocks />}><Stock /></RequireBranch>} />
          <Route path="/admin/menu" element={<Menus />} />
          <Route path="/admin/addon" element={<Addons />} />
          <Route path="/admin/karyawan" element={<Employees />} />
          <Route path="/admin/log" element={<Logs />} />
          <Route path="/admin/transaksi" element={<Transactions />} />
          <Route path="/admin/kasir" element={<CashierBoard readOnly />} />
          <Route path="/admin/antrean" element={<RequireBranch all={<AllWaitlists />}><Waitlist /></RequireBranch>} />
          <Route path="/admin/meja" element={<RequireBranch all={<AllTables />}><Tables /></RequireBranch>} />
          <Route path="/admin/akun" element={<Account />} />
          <Route element={<RequireRole roles={['super_admin']} />}>
            <Route path="/admin/cabang" element={<Branches />} />
            <Route path="/admin/promo" element={<Promos />} />
            <Route path="/admin/usaha" element={<CompanyProfile />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<UnknownAddress />} />
    </Routes>
  );
}
