import { useEffect, type ReactNode } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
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
import { accountProviderLabel } from '../core/lib/accountLabel';
import { backgroundAlertsEnabled, syncAlertContext } from '../core/lib/push';
import { getActiveConstitution, useStore } from '../core/store/useStore';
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
        width={36}
        height={36}
        className="h-9 w-9 shrink-0 rounded-md object-cover ring-1 ring-line2"
      />
      {!compact ? (
        <div className="leading-none">
          <div className="font-display text-[19px] font-semibold tracking-[-0.01em] text-ink">
            PaceGuard
          </div>
          <div className="mt-1 font-mono text-[8.5px] font-medium uppercase tracking-[0.18em] text-faint">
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
        className="flex h-9 w-9 items-center justify-center rounded-md border border-line bg-panel text-ink transition hover:border-line2"
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {isDark ? <Sun className="h-4 w-4 text-olive" /> : <Moon className="h-4 w-4" />}
      </button>
    );
  }

  return (
    <div
      className="grid grid-cols-2 rounded-md border border-line bg-panel2/80 p-0.5"
      role="group"
      aria-label="Appearance"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        className={cn(
          'flex items-center justify-center gap-1.5 rounded-[4px] py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] transition',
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
          'flex items-center justify-center gap-1.5 rounded-[4px] py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] transition',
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
  const location = useLocation();
  const state = useStore((s) => s.state);
  const unread = state.notifications.filter((n) => !n.readAt).length;
  const simulated = Boolean(state.simulator.scenario);
  const deriv = state.deriv;
  const onDemo = location.pathname === '/demo';
  const activeConstitution = getActiveConstitution(state);

  useEffect(() => {
    if (!backgroundAlertsEnabled() || !activeConstitution) return;
    void syncAlertContext({
      constitution: activeConstitution,
      timezone: state.profile.timezone || 'UTC',
      currency: state.profile.currency || 'USD',
      accountId: state.deriv?.accountId ?? null,
    });
  }, [
    activeConstitution?.id,
    activeConstitution?.version,
    state.profile.timezone,
    state.profile.currency,
    state.deriv?.accountId,
  ]);

  return (
    <div className="relative min-h-full">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-panel focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink focus:shadow-[var(--shadow-card)]"
      >
        Skip to content
      </a>
      <div className="pointer-events-none fixed inset-0 -z-10 bg-deep" />
      <div className="pointer-events-none fixed inset-0 -z-10 ledger-grid ledger-grid-fade opacity-70" />
      <div className="pointer-events-none fixed inset-0 -z-10 app-glow-a" />
      <div className="pointer-events-none fixed inset-0 -z-10 app-glow-b" />

      {/* desktop instrument rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-bg/92 backdrop-blur-xl lg:flex">
        <div className="px-4 pt-5 pb-4">
          <NavLink to="/" aria-label="PaceGuard landing page">
            <Brand />
          </NavLink>
          <div className="mt-4 flex items-center gap-1.5 border-t border-line pt-3">
            <span className="h-1.5 w-1.5 rounded-full bg-olive" />
            <span className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-faint">
              Read-only mirror
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5" aria-label="Primary">
          {NAV.map((item, i) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'group relative flex items-center gap-2.5 rounded-md px-2.5 py-2.5 text-[13px] font-medium transition duration-150',
                    isActive
                      ? 'bg-panel2 text-ink'
                      : 'text-muted hover:bg-panel2/60 hover:text-ink'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute inset-y-2 left-0 w-[2px] transition',
                        isActive ? 'bg-olive' : 'bg-transparent'
                      )}
                    />
                    <span
                      className={cn(
                        'w-5 shrink-0 font-mono text-[9.5px] tabular-nums',
                        isActive ? 'text-olive' : 'text-faint'
                      )}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <Icon
                      className={cn(
                        'h-[16px] w-[16px] shrink-0',
                        isActive ? 'text-olive' : 'text-faint'
                      )}
                    />
                    <span className="flex-1">{item.label}</span>
                    {item.badge && unread > 0 ? (
                      <span className="rounded-[3px] bg-olive px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tabular-nums leading-none text-onolive">
                        {unread}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            );
          })}

          <div className="pt-3">
            <NavLink
              to="/demo"
              className={cn(
                'flex w-full items-center gap-3 rounded-md border p-2.5 text-left transition duration-150',
                onDemo
                  ? 'border-action bg-action text-onaction'
                  : 'border-line2 bg-panel2/60 text-ink hover:border-olive/50 hover:bg-panel2'
              )}
            >
              <div
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px]',
                  onDemo ? 'bg-onaction/15 text-onaction' : 'bg-signal text-[#0c0e08]'
                )}
              >
                <Play className="h-3.5 w-3.5 fill-current" />
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold leading-tight">Live session</div>
                <div
                  className={cn(
                    'mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em]',
                    onDemo ? 'text-onaction/70' : 'text-faint'
                  )}
                >
                  Interactive replay
                </div>
              </div>
            </NavLink>
          </div>
        </nav>

        <div className="space-y-3 border-t border-line px-3.5 py-4">
          <Link
            to="/connect"
            className="flex w-full items-center justify-between rounded-md border border-line bg-panel px-2.5 py-2 text-left transition hover:border-line2"
          >
            {deriv ? (
              <Badge label={`${accountProviderLabel(deriv)} · ${deriv.accountId}`} tone="live" dot />
            ) : simulated ? (
              <Badge label="Simulated · Connect" tone="sim" dot />
            ) : (
              <Badge label="Connect demo account" tone="neutral" dot />
            )}
          </Link>
          <ThemeToggle />
          <p className="font-mono text-[8.5px] uppercase leading-relaxed tracking-[0.12em] text-faint">
            Observation only · never places or blocks trades
          </p>
        </div>
      </aside>

      {/* mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/92 px-4 py-3 backdrop-blur-xl lg:hidden">
        <NavLink to="/" aria-label="PaceGuard landing page">
          <Brand />
        </NavLink>
        <div className="flex items-center gap-2">
          {simulated ? <Badge label="Simulated" tone="sim" /> : null}
          <ThemeToggle compact />
          <Link
            to="/notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-md border border-line bg-panel text-ink"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unread > 0 ? (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-[3px] bg-olive px-1 font-mono text-[9px] font-semibold tabular-nums text-onolive">
                {unread}
              </span>
            ) : null}
          </Link>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="pb-24 lg:pb-10 lg:pl-[248px]">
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
                    'relative flex flex-col items-center gap-1 py-2.5 text-[9px] font-medium uppercase tracking-[0.08em] transition',
                    isActive ? 'text-olive' : 'text-faint'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute inset-x-3 top-0 h-[2px] transition',
                        isActive ? 'bg-olive' : 'bg-transparent'
                      )}
                    />
                    <Icon className="h-[18px] w-[18px]" />
                    {item.label}
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
