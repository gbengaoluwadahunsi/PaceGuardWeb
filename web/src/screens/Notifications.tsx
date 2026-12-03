import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, ChevronRight } from 'lucide-react';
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
import { useStore } from '../core/store/useStore';
import { fmtDateTime, timeAgo } from '../core/lib/format';

export default function Notifications() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const markRead = useStore((x) => x.markNotificationRead);
  const markAll = useStore((x) => x.markAllNotificationsRead);
  const [perm, setPerm] = useState<DesktopPermission>(() => getDesktopPermission());

  const unread = s.notifications.filter((n) => !n.readAt).length;
  const notifications = s.notifications
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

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
          text="Behavioural prompts appear here when an insight is detected. Run a sample scenario to generate them."
        />
      )}

      <Tiny className="mt-4 text-center">
        Notifications are prompts, never coercion. You can ignore or dismiss them.
      </Tiny>
    </div>
  );
}
