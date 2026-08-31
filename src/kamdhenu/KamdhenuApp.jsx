import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectKamdhenuRole } from '../store/slices/kamdhenuAuthSlice.js';
import KamdhenuLogin from './KamdhenuLogin.jsx';
import KamdhenuProtectedRoute from './KamdhenuProtectedRoute.jsx';
import KamdhenuLayout from './KamdhenuLayout.jsx';

/* Route-level code splitting: a page's code is fetched the first time it is
   opened, instead of every page shipping in the initial bundle. The layout,
   guards and login stay eager — they are on the critical path for every
   single load, so deferring them would only add a round trip. */
const KamdhenuDashboardPage = lazy(() => import('./pages/KamdhenuDashboardPage.jsx'));
// One page, four masters — kind comes from the route.
const KamdhenuMasterDetailPage = lazy(() => import('./pages/KamdhenuMasterDetailPage.jsx'));
const KamdhenuJobWorkListPage = lazy(() => import('./pages/KamdhenuJobWorkListPage.jsx'));
const KamdhenuJobWorkFormPage = lazy(() => import('./pages/KamdhenuJobWorkFormPage.jsx'));
const KamdhenuSitesPage = lazy(() => import('./pages/KamdhenuSitesPage.jsx'));
const KamdhenuMaterialsPage = lazy(() => import('./pages/KamdhenuMaterialsPage.jsx'));
const KamdhenuMembersPage = lazy(() => import('./pages/KamdhenuMembersPage.jsx'));
// Members no longer use the shared master detail/modal: they carry identity
// documents, attendance and a permit history, none of which that page can
// express. The other four masters still use it.
const KamdhenuMemberFormPage = lazy(() => import('./pages/KamdhenuMemberFormPage.jsx'));
const KamdhenuMemberDetailPage = lazy(() => import('./pages/KamdhenuMemberDetailPage.jsx'));
const KamdhenuEquipmentPage = lazy(() => import('./pages/KamdhenuEquipmentPage.jsx'));
const KamdhenuPoListPage = lazy(() => import('./pages/KamdhenuPoListPage.jsx'));
const KamdhenuPoFormPage = lazy(() => import('./pages/KamdhenuPoFormPage.jsx'));
const KamdhenuPoDetailPage = lazy(() => import('./pages/KamdhenuPoDetailPage.jsx'));
const KamdhenuVoucherListPage = lazy(() => import('./pages/KamdhenuVoucherListPage.jsx'));
const KamdhenuMaterialInFormPage = lazy(() => import('./pages/KamdhenuMaterialInFormPage.jsx'));
const KamdhenuMaterialOutFormPage = lazy(() => import('./pages/KamdhenuMaterialOutFormPage.jsx'));
const KamdhenuJobWorkViewPage = lazy(() => import('./pages/KamdhenuJobWorkViewPage.jsx'));
const KamdhenuEquipmentProgressPage = lazy(() => import('./pages/KamdhenuEquipmentProgressPage.jsx'));
const KamdhenuMarkDonePage = lazy(() => import('./pages/KamdhenuMarkDonePage.jsx'));
const KamdhenuVoucherViewPage = lazy(() => import('./pages/KamdhenuVoucherViewPage.jsx'));
const KamdhenuStockPage = lazy(() => import('./pages/KamdhenuStockPage.jsx'));
// Attendance — lazy like every other page tree, so the module costs nothing
// to a session that never opens it.
const KamdhenuMarkAttendancePage = lazy(() => import('./pages/KamdhenuMarkAttendancePage.jsx'));
const KamdhenuDailyAttendancePage = lazy(() => import('./pages/KamdhenuDailyAttendancePage.jsx'));
const KamdhenuMonthlyAttendancePage = lazy(() => import('./pages/KamdhenuMonthlyAttendancePage.jsx'));
const KamdhenuRegisterFacePage = lazy(() => import('./pages/KamdhenuRegisterFacePage.jsx'));
const KamdhenuReportsPage = lazy(() => import('./pages/KamdhenuReportsPage.jsx'));
const KamdhenuSettingsPage = lazy(() => import('./pages/KamdhenuSettingsPage.jsx'));
const KamdhenuMorePage = lazy(() => import('./pages/KamdhenuMorePage.jsx'));
const KamdhenuProfilePage = lazy(() => import('./pages/KamdhenuProfilePage.jsx'));
const KamdhenuHelpPage = lazy(() => import('./pages/KamdhenuHelpPage.jsx'));
const KamdhenuAboutPage = lazy(() => import('./pages/KamdhenuAboutPage.jsx'));

/** Redirects to the dashboard when the signed-in role isn't in `roles` —
 *  route-level twin of the sidebar's role filtering. */
function RequireRole({ roles, children }) {
  const role = useSelector(selectKamdhenuRole) || 'ADMIN';
  if (!roles.includes(role)) return <Navigate to="/kamdhenu/dashboard" replace />;
  return children;
}

const adminOnly = (page) => <RequireRole roles={['ADMIN']}>{page}</RequireRole>;
const adminOrSupervisor = (page) => <RequireRole roles={['ADMIN', 'SUPERVISOR']}>{page}</RequireRole>;

/** Entirely separate route tree from <App/> and <PlatformApp/> — mounted
 *  instead of them (never alongside) by main.jsx's `?portal=adminkamdhenu`
 *  check, so it can't interfere with either existing app's routing.
 *
 *  `nativeEntryPath` is supplied only by the mobile shell
 *  (`native/NativeApp`), which reaches this tree when the company code maps to
 *  Kamdhenu. The app launches at `/`, which on web has no meaning here (the
 *  catch-all sends it to login); natively it becomes the already-decided entry
 *  route — dashboard for a verified session, login otherwise. */
export default function KamdhenuApp({ nativeEntryPath }) {
  return (
    <Suspense fallback={<div className="page"><div className="panel__empty"><span className="spinner" /></div></div>}>
    <Routes>
      {nativeEntryPath && <Route path="/" element={<Navigate to={nativeEntryPath} replace />} />}
      <Route path="/kamdhenu/login" element={<KamdhenuLogin />} />
      <Route
        path="/kamdhenu"
        element={
          <KamdhenuProtectedRoute>
            <KamdhenuLayout />
          </KamdhenuProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/kamdhenu/dashboard" replace />} />
        <Route path="dashboard" element={<KamdhenuDashboardPage />} />

        {/* Job Work — the core module (ADMIN + SUPERVISOR write). v2: create →
            IN_PROGRESS, after-picture upload on the view page → DONE (no edit). */}
        <Route path="job-works" element={adminOrSupervisor(<KamdhenuJobWorkListPage />)} />
        <Route path="job-works/new" element={adminOrSupervisor(<KamdhenuJobWorkFormPage />)} />
        <Route path="job-works/:id" element={adminOrSupervisor(<KamdhenuJobWorkViewPage />)} />

        {/* Equipment Progress — read-only, derived from job work units, so it
            is open to every signed-in role (the service scopes staff to their
            own site). */}
        {/* `key` matters: both routes render the SAME component, so React
            would otherwise reuse the instance across the two and carry the
            other tab's site filter and page number over with it. */}
        <Route path="equipment-progress" element={<KamdhenuEquipmentProgressPage key="progress" />} />
        <Route path="equipment-done" element={<KamdhenuEquipmentProgressPage key="done" doneOnly />} />
        {/* Completing units is a write, so it follows Job Work's permissions
            rather than Equipment Progress's read-only openness. */}
        <Route path="equipment-progress/mark-done" element={adminOrSupervisor(<KamdhenuMarkDonePage />)} />

        {/* Masters — ADMIN only */}
        <Route path="sites" element={adminOnly(<KamdhenuSitesPage />)} />
        <Route path="equipment" element={adminOnly(<KamdhenuEquipmentPage />)} />
        <Route path="members" element={adminOnly(<KamdhenuMembersPage />)} />
        <Route path="materials" element={adminOnly(<KamdhenuMaterialsPage />)} />
        {/* Master detail pages. One component serves all four — see
            `KamdhenuMasterDetailPage`'s MASTERS config. Declared AFTER the
            list routes; `path="x/:id"` cannot shadow `path="x"`, but keeping
            them together makes the pairing obvious. */}
        <Route path="sites/:id" element={adminOnly(<KamdhenuMasterDetailPage kind="sites" />)} />
        <Route path="equipment/:id" element={adminOnly(<KamdhenuMasterDetailPage kind="equipment" />)} />
        {/* `new` and `:id/edit` are declared BEFORE `:id`, or "new" is read as
            a member id and the detail page 404s on it. */}
        <Route path="members/new" element={adminOnly(<KamdhenuMemberFormPage />)} />
        <Route path="members/:id/edit" element={adminOnly(<KamdhenuMemberFormPage />)} />
        <Route path="members/:id" element={adminOnly(<KamdhenuMemberDetailPage />)} />
        <Route path="materials/:id" element={adminOnly(<KamdhenuMasterDetailPage kind="materials" />)} />

        {/* Work orders (routes/API keep the historical "purchase-orders"
            naming; only UI labels say Work Order) — ADMIN only */}
        <Route path="purchase-orders" element={adminOnly(<KamdhenuPoListPage />)} />
        <Route path="purchase-orders/new" element={adminOnly(<KamdhenuPoFormPage />)} />
        <Route path="purchase-orders/:id" element={adminOnly(<KamdhenuPoDetailPage />)} />
        <Route path="purchase-orders/:id/edit" element={adminOnly(<KamdhenuPoFormPage />)} />

        {/* Material IN — ADMIN + SUPERVISOR */}
        <Route path="material-in" element={adminOrSupervisor(<KamdhenuVoucherListPage kind="IN" />)} />
        <Route path="material-in/new" element={adminOrSupervisor(<KamdhenuMaterialInFormPage />)} />
        <Route path="material-in/:id" element={adminOrSupervisor(<KamdhenuVoucherViewPage kind="IN" />)} />
        <Route path="material-in/:id/edit" element={adminOrSupervisor(<KamdhenuMaterialInFormPage />)} />

        {/* Material OUT — ADMIN + SUPERVISOR */}
        <Route path="material-out" element={adminOrSupervisor(<KamdhenuVoucherListPage kind="OUT" />)} />
        <Route path="material-out/new" element={adminOrSupervisor(<KamdhenuMaterialOutFormPage />)} />
        <Route path="material-out/:id" element={adminOrSupervisor(<KamdhenuVoucherViewPage kind="OUT" />)} />
        <Route path="material-out/:id/edit" element={adminOrSupervisor(<KamdhenuMaterialOutFormPage />)} />

        <Route path="stock" element={<KamdhenuStockPage />} />
        <Route path="attendance/mark" element={<KamdhenuMarkAttendancePage />} />
        <Route path="attendance/daily" element={<KamdhenuDailyAttendancePage />} />
        <Route path="attendance/monthly" element={<KamdhenuMonthlyAttendancePage />} />
        <Route path="attendance/faces" element={<KamdhenuRegisterFacePage />} />
        <Route path="reports" element={adminOrSupervisor(<KamdhenuReportsPage />)} />
        <Route path="settings" element={adminOnly(<KamdhenuSettingsPage />)} />

        {/* "More" and its sub-pages — the mobile menu, open to every role.
            They sit under /more/* so the bottom bar's More stays highlighted
            while you're inside one of them (NavLink prefix-matches). */}
        <Route path="more" element={<KamdhenuMorePage />} />
        <Route path="more/profile" element={<KamdhenuProfilePage />} />
        <Route path="more/help" element={<KamdhenuHelpPage />} />
        <Route path="more/about" element={<KamdhenuAboutPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/kamdhenu/login" replace />} />
    </Routes>
    </Suspense>
  );
}
