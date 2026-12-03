export type DesktopPermission = NotificationPermission | 'unsupported';

export function isDesktopNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getDesktopPermission(): DesktopPermission {
  if (!isDesktopNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestDesktopPermission(): Promise<DesktopPermission> {
  if (!isDesktopNotificationSupported()) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export function sendDesktopNotification(opts: {
  title: string;
  body: string;
  tag?: string;
  onClick?: () => void;
}): boolean {
  if (!isDesktopNotificationSupported()) return false;
  if (window.Notification.permission !== 'granted') return false;
  try {
    const n = new window.Notification(opts.title, {
      body: opts.body,
      icon: '/logo.png',
      badge: '/favicon.png',
      tag: opts.tag,
    });
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus restriction
      }
      opts.onClick?.();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
