import { useEffect } from 'react';
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { AppShell, Brand } from './components/AppShell';
import { ToastHost } from './components/toast';
import { useStore } from './core/store/useStore';
import Landing from './screens/Landing';
import Home from './screens/Home';
import WhyPaceGuard from './screens/WhyPaceGuard';
import Approach from './screens/Approach';
import TamperLab from './screens/TamperLab';
import Demo from './screens/Demo';
import Constitution from './screens/Constitution';
import ConstitutionBuild from './screens/ConstitutionBuild';
import Profile from './screens/Profile';
import EventDetail from './screens/EventDetail';

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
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
  return (
    <AppShell>
      <Outlet />
    </AppShell>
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
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<ShellLayout />}>
          <Route path="/why" element={<WhyPaceGuard />} />
          <Route path="/approach" element={<Approach />} />
          <Route path="/lab" element={<TamperLab />} />
          <Route path="/home" element={<Home />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="/constitution" element={<Constitution />} />
          <Route path="/constitution/build" element={<ConstitutionBuild />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/event/:id" element={<EventDetail />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastHost />
    </>
  );
}
