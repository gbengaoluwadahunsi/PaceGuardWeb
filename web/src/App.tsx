import { useEffect } from 'react';
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { AppShell, Brand } from './components/AppShell';
import { setDesktopNavigator } from './core/lib/desktopNotify';
import { ToastHost } from './components/toast';
import { useStore } from './core/store/useStore';
import Landing from './screens/Landing';
import Onboarding from './screens/Onboarding';
import Home from './screens/Home';
import WhyPaceGuard from './screens/WhyPaceGuard';
import Demo from './screens/Demo';
import Insights from './screens/Insights';
import Constitution from './screens/Constitution';
import ConstitutionBuild from './screens/ConstitutionBuild';
import Activity from './screens/Activity';
import Profile from './screens/Profile';
import Notifications from './screens/Notifications';
import Cooldown from './screens/Cooldown';
import EventDetail from './screens/EventDetail';
import TradeDetail from './screens/TradeDetail';
import Connect from './screens/Connect';
import Auth from './screens/Auth';

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function DesktopNavigation() {
  const navigate = useNavigate();
  useEffect(() => {
    setDesktopNavigator((path) => navigate(path));
    return () => setDesktopNavigator(null);
  }, [navigate]);
  return null;
}

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-deep">
      <div className="flex flex-col items-center gap-4">
        <Brand />
        <div className="h-1 w-24 overflow-hidden rounded-full bg-panel3">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-olive" />
        </div>
      </div>
    </div>
  );
}

function ShellLayout() {
  const consented = useStore((s) => Boolean(s.state.profile.consentAt));
  if (!consented) return <Navigate to="/onboarding" replace />;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function WhyLayout() {
  const consented = useStore((s) => Boolean(s.state.profile.consentAt));
  if (consented) {
    return (
      <AppShell>
        <WhyPaceGuard />
      </AppShell>
    );
  }
  return (
    <div className="min-h-screen bg-deep">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <WhyPaceGuard />
      </div>
    </div>
  );
}

export default function App() {
  const hydrated = useStore((s) => s.hydrated);
  const init = useStore((s) => s.init);

  useEffect(() => {
    void init();
  }, [init]);

  if (!hydrated) return <Splash />;

  return (
    <>
      <ScrollTop />
      <DesktopNavigation />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/why" element={<WhyLayout />} />
        <Route path="/onboarding" element={<Onboarding />} />
        <Route element={<ShellLayout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/constitution" element={<Constitution />} />
          <Route path="/constitution/build" element={<ConstitutionBuild />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/cooldown" element={<Cooldown />} />
          <Route path="/event/:id" element={<EventDetail />} />
          <Route path="/trade/:id" element={<TradeDetail />} />
          <Route path="/connect" element={<Connect />} />
          <Route path="/auth" element={<Auth />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastHost />
    </>
  );
}
