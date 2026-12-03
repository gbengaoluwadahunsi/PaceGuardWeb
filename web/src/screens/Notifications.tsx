import { useNavigate } from 'react-router-dom';
import { BellOff, ChevronRight } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Small,
  Tiny,
} from '../components/ui';
import { useStore } from '../core/store/useStore';
import { fmtDateTime, timeAgo } from '../core/lib/format';

export default function Notifications() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const markRead = useStore((x) => x.markNotificationRead);
  const markAll = useStore((x) => x.markAllNotificationsRead);

  const unread = s.notifications.filter((n) => !n.readAt).length;
  const notifications = s.notifications
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Behavioural prompts and reflections."
        right={unread ? <Badge label={`${unread} unread`} tone="warn" /> : undefined}
      />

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
