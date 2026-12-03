import { type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Compass,
  Home,
  LineChart,
  Moon,
  Play,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { useTheme } from '../core/lib/theme';
import { useStore } from '../core/store/useStore';
import { cn } from '../lib/cn';
import { Badge } from './ui';

const NAV: Array<{
  to: string;
  label: string;
  icon: typeof Home;
  end?: boolean;
  badge?: boolean;
  mobileHide?: boolean;
}> = [
  { to: '/home', label: 'Home', icon: Home, end: true },
  { to: '/constitution', label: 'Constitution', icon: ShieldCheck },
  { to: '/activity', label: 'Activity', icon: Activity },
  { to: '/insights', label: 'Insights', icon: LineChart },
  { to: '/why', label: 'Why PaceGuard', icon: Compass, mobileHide: true },
  { to: '/notifications', label: 'Notifications', icon: Bell, badge: true, mobileHide: true },
  { to: '/profile', label: 'Profile', icon: User },
];

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/logo.png"
        alt="PaceGuard logo"
        className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-line2 shadow-xs"
      />
      {!compact ? (
        <div className="leading-none">
          <div className="font-display text-[16.5px] font-extrabold tracking-[-0.025em] text-ink">
            PaceGuard
          </div>
          <div className="mt-1 whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[0.14em] text-faint">
            Trading guardrails
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme, toggle] = useTheme();
  const isDark = theme === 'dark';

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggle}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-panel text-ink shadow-xs transition hover:border-line2"
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {isDark ? <Sun className="h-4 w-4 text-olive" /> : <Moon className="h-4 w-4" />}
      </button>
    );
  }

  return (
    <div
      className="grid grid-cols-2 rounded-xl border border-line bg-panel2/90 p-1"
      role="group"
      aria-label="Appearance"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        className={cn(
          'flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-semibold transition',
          !isDark
            ? 'bg-panel text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
            : 'text-muted hover:text-ink'
        )}
      >
        <Sun className="h-3.5 w-3.5" />
        Light
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        className={cn(
          'flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-semibold transition',
          isDark
            ? 'bg-panel text-ink shadow-[0_1px_2px_rgba(0,0,0,0.2)]'
            : 'text-muted hover:text-ink'
        )}
      >
        <Moon className="h-3.5 w-3.5" />
        Dark
      </button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const state = useStore((s) => s.state);
  const unread = state.notifications.filter((n) => !n.readAt).length;
  const simulated = Boolean(state.simulator.scenario);
  const deriv = state.deriv;
  const onDemo = location.pathname === '/demo';

  return (
    <div className="relative min-h-full">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-deep" />
      <div className="pointer-events-none fixed inset-0 -z-10 app-glow-a" />
      <div className="pointer-events-none fixed inset-0 -z-10 app-glow-b" />

      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[244px] flex-col border-r border-line bg-bg/90 backdrop-blur-xl lg:flex">
        <div className="px-5 pt-5 pb-4">
          <NavLink to="/" aria-label="PaceGuard landing page">
            <Brand />
          </NavLink>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition duration-150',
                    isActive
                      ? 'bg-panel text-ink shadow-[var(--shadow-card)] ring-1 ring-line'
                      : 'text-muted hover:bg-panel2/80 hover:text-ink'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        'h-[17px] w-[17px] shrink-0',
                        isActive ? 'text-olive' : 'text-faint'
                      )}
                    />
                    <span className="flex-1">{item.label}</span>
                    {item.badge && unread > 0 ? (
                      <span className="rounded-full bg-olive px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none text-onolive">
                        {unread}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            );
          })}

          <div className="pt-3">
            <button
              onClick={() => navigate('/demo')}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition duration-150',
                onDemo
                  ? 'border-olive bg-olive text-onolive shadow-[var(--shadow-primary)]'
                  : 'border-olive/25 bg-olive/10 text-ink hover:border-olive/40 hover:bg-olive/15'
              )}
            >
              <div
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                  onDemo ? 'bg-onolive/15 text-onolive' : 'bg-olive text-onolive'
                )}
              >
                <Play className="h-3.5 w-3.5 fill-current" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-bold leading-tight">Live session</div>
                <div
                  className={cn(
                    'text-[10.5px] leading-tight',
                    onDemo ? 'text-onolive/80' : 'text-muted'
                  )}
                >
                  Interactive replay
                </div>
              </div>
            </button>
          </div>
        </nav>

        <div className="space-y-3 border-t border-line px-4 py-4">
          <button
            type="button"
            onClick={() => navigate('/connect')}
            className="flex w-full items-center justify-between rounded-xl border border-line bg-panel px-2.5 py-2 text-left transition hover:border-line2"
          >
            {deriv ? (
              <Badge label={`Deriv · ${deriv.accountId}`} tone="live" dot />
            ) : simulated ? (
              <Badge label="Simulated · Connect Deriv" tone="sim" dot />
            ) : (
              <Badge label="Connect Deriv Demo" tone="neutral" dot />
            )}
          </button>
          <ThemeToggle />
          <p className="text-[10.5px] leading-4 text-faint">
            Behavioural observation only. Never places or blocks trades.
          </p>
        </div>
      </aside>

      {/* mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/90 px-4 py-3 backdrop-blur-xl lg:hidden">
        <NavLink to="/" aria-label="PaceGuard landing page">
          <Brand />
        </NavLink>
        <div className="flex items-center gap-2">
          {simulated ? <Badge label="Simulated" tone="sim" /> : null}
          <ThemeToggle compact />
          <button
            onClick={() => navigate('/notifications')}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-line bg-panel text-ink shadow-xs"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unread > 0 ? (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-olive px-1 text-[9px] font-bold tabular-nums text-onolive">
                {unread}
              </span>
            ) : null}
          </button>
        </div>
      </header>

      <main className="pb-24 lg:pb-10 lg:pl-[244px]">
        <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
          {children}
        </div>
      </main>

      {/* mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.filter((x) => !x.mobileHide).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-0.5 py-2.5 text-[9.5px] font-semibold transition',
                    isActive ? 'text-olive' : 'text-faint'
                  )
                }
              >
                <Icon className="h-[18px] w-[18px]" />
                {item.label}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
