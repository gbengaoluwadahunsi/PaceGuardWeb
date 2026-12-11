import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, BellRing, ChevronRight, RefreshCw } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Small,
  Tiny,
} from '../components/ui';
import { toast } from '../components/toast';
import {
  getDesktopPermission,
  requestDesktopPermission,
  sendDesktopNotification,
  type DesktopPermission,
} from '../core/lib/desktopNotify';
import {
  disableBackgroundAlerts,
  enableBackgroundAlerts,
  getBackgroundAlertStatus,
  sendTestBackgroundAlert,
  type BackgroundAlertStatus,
} from '../core/lib/push';
import { getActiveConstitution, useStore } from '../core/store/useStore';
import { fmtDateTime, timeAgo } from '../core/lib/format';

export default function Notifications() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const markRead = useStore((x) => x.markNotificationRead);
  const markAll = useStore((x) => x.markAllNotificationsRead);
  const [perm, setPerm] = useState<DesktopPermission>(() => getDesktopPermission());
  const [bg, setBg] = useState<BackgroundAlertStatus | null>(null);
  const [bgBusy, setBgBusy] = useState(false);

  const active = getActiveConstitution(s);
  const unread = s.notifications.filter((n) => !n.readAt).length;
  const notifications = s.notifications
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const refreshBackground = async () => {
    setBg(await getBackgroundAlertStatus());
  };

  useEffect(() => {
    void refreshBackground();
  }, []);

  useEffect(() => {
    if (!bg?.enabled) return;
    const id = window.setInterval(() => void refreshBackground(), 15000);
    return () => window.clearInterval(id);
  }, [bg?.enabled]);

  useEffect(() => {
    const onFocus = () => void refreshBackground();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  const alertContext = {
    constitution: active,
    timezone: s.profile.timezone || 'UTC',
    currency: s.profile.currency || 'USD',
    accountId: s.deriv?.accountId ?? null,
  };

  const enableBackground = async () => {
    setBgBusy(true);
    const result = await enableBackgroundAlerts(alertContext);
    toast(result.message);
    await refreshBackground();
    setBgBusy(false);
  };

  const disableBackground = async () => {
    setBgBusy(true);
    const result = await disableBackgroundAlerts();
    toast(result.message);
    await refreshBackground();
    setBgBusy(false);
  };

  const testBackground = async () => {
    const result = await sendTestBackgroundAlert();
    toast(result.message);
  };

  const bgLabel = !bg
    ? 'Checking…'
    : !bg.configured
      ? 'Local only'
      : !bg.supported
        ? 'Unsupported'
        : !bg.serviceOnline
          ? 'Service offline'
          : bg.fixture
            ? 'Test fixture'
            : !bg.hasToken
              ? 'No demo token'
              : !bg.hasContext
                ? 'Waiting for plan'
                : bg.monitoring
                  ? 'Monitoring demo'
                  : 'Ready';
  const bgTone =
    !bg?.configured
      ? 'neutral'
      : bg?.fixture
        ? 'warn'
        : bg?.monitoring && bg.hasContext && bg.subscribed
          ? 'live'
          : !bg?.serviceOnline
            ? 'warn'
            : bg?.hasToken && !bg.hasContext
              ? 'warn'
              : 'neutral';
  const canEnable = Boolean(
    bg?.serviceOnline && (bg.fixture || bg.hasToken)
  );

  const enableDesktop = async () => {
    const next = await requestDesktopPermission();
    setPerm(next);
    if (next === 'granted') {
      sendDesktopNotification({
        title: 'PaceGuard desktop alerts enabled',
        body: 'You will see PaceGuard alerts over MT5, Deriv, or any active window.',
        tag: 'paceguard-enable-test',
      });
      toast('Desktop alerts enabled.');
    } else if (next === 'denied') {
      toast('Notifications are blocked in your browser site settings.');
    }
  };

  const testDesktop = () => {
    const ok = sendDesktopNotification({
      title: 'PaceGuard · Loss-streak pause (3 losses)',
      body: 'Session −$4.32. Consider a 10-minute pause before your next trade.',
      tag: 'paceguard-test-alert',
      onClick: () => navigate('/cooldown'),
    });
    if (ok) toast('Test notification sent.');
    else toast('Enable browser notifications first.');
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Behavioural prompts and reflections."
        right={unread ? <Badge label={`${unread} unread`} tone="warn" /> : undefined}
      />

      {perm !== 'unsupported' ? (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-olive/12 text-olive">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[13.5px] font-bold text-ink">
                Desktop pop-up alerts (from PaceGuard)
              </div>
              <Small>
                {perm === 'granted'
                  ? 'Active — PaceGuard alerts pop up over MT5, Deriv, or any window when a limit crosses.'
                  : perm === 'denied'
                    ? 'Blocked in browser site settings. Allow notifications for this site to see pop-ups over MT5/Deriv.'
                    : 'Show native OS pop-ups over your trading platform whenever a guardrail crosses.'}
              </Small>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {perm === 'granted' ? (
              <Button size="sm" variant="secondary" onClick={testDesktop}>
                Send test alert
              </Button>
            ) : perm === 'default' ? (
              <Button size="sm" icon={Bell} onClick={() => void enableDesktop()}>
                Enable pop-ups
              </Button>
            ) : (
              <Badge label="Blocked in browser" tone="warn" />
            )}
          </div>
        </Card>
      ) : null}

      <Card className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-olive/12 text-olive">
            <BellRing className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[13.5px] font-bold text-ink">
              {bg && !bg.configured
                ? 'Background alerts (local monitor only)'
                : 'Background alerts (works when PaceGuard is closed)'}
            </div>
            <Small>
              {bg && !bg.configured
                ? 'This hosted demo supports the in-app feed and tab-open pop-ups. Always-on push runs from the local read-only monitor.'
                : 'A read-only local monitor checks new closed demo trades and pushes the exact trade that crossed your Constitution — no advice, no blocking.'}
            </Small>
            {bg && !bg.configured ? (
              <Tiny className="mt-1">
                Always-on push is not enabled in this deployment.
              </Tiny>
            ) : !bg?.serviceOnline ? (
              <Tiny className="mt-1">
                Start it with <code className="font-mono text-[10px]">npm run alerts</code>.
              </Tiny>
            ) : bg.fixture ? (
              <Tiny className="mt-1">
                Test fixture: alerts come from the seeded session, not your Deriv account.
              </Tiny>
            ) : !bg.hasToken ? (
              <Tiny className="mt-1">
                Add <code className="font-mono text-[10px]">DERIV_DEMO_TOKEN</code> to the
                root <code className="font-mono text-[10px]">.env</code>, then restart the
                service.
              </Tiny>
            ) : null}
            {bg?.lastError ? <Tiny className="mt-1">Monitor: {bg.lastError}</Tiny> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {bg?.configured ? (
            <button
              type="button"
              onClick={() => void refreshBackground()}
              aria-label="Refresh alert service status"
              title="Refresh alert service status"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-line bg-panel text-muted transition hover:text-ink"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <Badge label={bgLabel} tone={bgTone} dot={bg?.monitoring} />
          {bg && !bg.configured ? null : bg?.enabled ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => void testBackground()}>
                Send test
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={bgBusy}
                onClick={() => void disableBackground()}
              >
                Turn off
              </Button>
            </>
          ) : !active ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/constitution/build')}
            >
              Create Constitution
            </Button>
          ) : (
            <Button
              size="sm"
              icon={BellRing}
              disabled={bgBusy || !bg?.supported || !canEnable}
              onClick={() => void enableBackground()}
            >
              Enable
            </Button>
          )}
        </div>
      </Card>

      {unread ? (
        <Button variant="secondary" size="sm" className="mb-3" onClick={markAll}>
          Mark all read
        </Button>
      ) : null}

      {notifications.length ? (
        <div className="space-y-2">
          {notifications.map((notification) => (
            <button
              key={notification.id}
              onClick={() => {
                markRead(notification.id);
                if (notification.eventId) navigate(`/event/${notification.eventId}`);
              }}
              className={
                notification.readAt
                  ? 'flex w-full items-start gap-2.5 rounded-xl border border-line bg-panel2 p-3.5 text-left transition hover:bg-panel3'
                  : 'flex w-full items-start gap-2.5 rounded-xl border border-warn/35 bg-panel2 p-3.5 text-left transition hover:bg-panel3'
              }
            >
              <span
                className={
                  notification.readAt
                    ? 'mt-1.5 h-2 w-2 shrink-0 rounded-full bg-line3'
                    : 'mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold'
                }
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 text-[13.5px] font-bold text-ink">
                    {notification.title}
                  </div>
                  <Tiny>{timeAgo(notification.createdAt)}</Tiny>
                </div>
                <Small className="mt-0.5">{notification.body}</Small>
                <Tiny className="mt-1">{fmtDateTime(notification.createdAt)}</Tiny>
              </div>
              {notification.eventId ? (
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              ) : null}
            </button>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={BellOff}
          title="No notifications"
          text="This feed lists insights created when PaceGuard analyses new trades. Desktop pop-ups and background pushes are configured above and can still arrive."
          action={
            <Button size="sm" variant="secondary" onClick={() => navigate('/demo')}>
              Run the sample session
            </Button>
          }
        />
      )}

      <Tiny className="mt-4 text-center">
        Notifications are prompts, never coercion. You can ignore or dismiss them.
      </Tiny>
    </div>
  );
}
