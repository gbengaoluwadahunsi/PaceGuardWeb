import type { Constitution } from '../types';

const CONFIGURED_API_URL = (
  import.meta.env.VITE_ALERT_API_URL as string | undefined
)?.trim();
const API_URL = (
  CONFIGURED_API_URL ||
  (import.meta.env.DEV ? 'http://127.0.0.1:4100' : '')
).replace(/\/$/, '');
const ALERTS_CONFIGURED = Boolean(API_URL);
const ENABLED_KEY = 'paceguard:background_alerts';

export type BackgroundAlertStatus = {
  configured: boolean;
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  enabled: boolean;
  subscribed: boolean;
  serviceOnline: boolean;
  monitoring: boolean;
  hasToken: boolean;
  fixture: boolean;
  hasContext: boolean;
  subscriptions: number;
  lastCheckedAt: string | null;
  lastError: string | null;
};

export type AlertContext = {
  constitution: Constitution | null;
  timezone: string;
  currency: string;
  accountId?: string | null;
};

type HealthResponse = {
  ok?: boolean;
  monitoring?: boolean;
  hasToken?: boolean;
  fixture?: boolean;
  context?: { accountId?: string; version?: number; rules?: number } | null;
  subscriptions?: number;
  lastCheckedAt?: string | null;
  lastError?: string | null;
};

function supported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

function enabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function setEnabled(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(ENABLED_KEY, '1');
    else window.localStorage.removeItem(ENABLED_KEY);
  } catch {
    // ignore storage failures
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalised = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(normalised);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

async function fetchJson<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 5000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    const text = await res.text();
    const body = text ? (JSON.parse(text) as T) : ({} as T);
    if (!res.ok) {
      const message =
        (body as { error?: string }).error || `Alert service error ${res.status}`;
      throw new Error(message);
    }
    return body;
  } finally {
    window.clearTimeout(timer);
  }
}

async function workerRegistration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

async function existingSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

export function backgroundAlertsEnabled(): boolean {
  return enabled();
}

export async function getBackgroundAlertStatus(): Promise<BackgroundAlertStatus> {
  const isSupported = supported();
  const permission = isSupported
    ? window.Notification.permission
    : 'unsupported';
  const subscription = isSupported ? await existingSubscription() : null;

  let health: HealthResponse | null = null;
  if (ALERTS_CONFIGURED) {
    try {
      health = await fetchJson<HealthResponse>('/health', { method: 'GET' }, 2500);
    } catch {
      health = null;
    }
  }

  return {
    configured: ALERTS_CONFIGURED,
    supported: isSupported,
    permission,
    enabled: enabled(),
    subscribed: Boolean(subscription),
    serviceOnline: health?.ok === true,
    monitoring: Boolean(health?.monitoring),
    hasToken: Boolean(health?.hasToken),
    fixture: Boolean(health?.fixture),
    hasContext: Boolean(health?.context),
    subscriptions: health?.subscriptions ?? 0,
    lastCheckedAt: health?.lastCheckedAt ?? null,
    lastError: health?.lastError ?? null,
  };
}

export async function syncAlertContext(
  context: AlertContext
): Promise<boolean> {
  if (!context.constitution || !ALERTS_CONFIGURED) return false;
  try {
    await fetchJson('/state', {
      method: 'POST',
      body: JSON.stringify({
        accountId: context.accountId ?? '',
        currency: context.currency,
        timezone: context.timezone,
        constitution: {
          name: context.constitution.name,
          version: context.constitution.version,
          rules: context.constitution.rules,
          commitments: context.constitution.commitments,
        },
      }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function enableBackgroundAlerts(
  context: AlertContext
): Promise<{ ok: boolean; message: string }> {
  if (!ALERTS_CONFIGURED) {
    return {
      ok: false,
      message: 'Background alerts are not configured in this deployment.',
    };
  }
  if (!supported()) {
    return {
      ok: false,
      message: 'This browser does not support background push alerts.',
    };
  }

  const permission = await window.Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      message:
        permission === 'denied'
          ? 'Notifications are blocked in browser site settings.'
          : 'Notification permission was not granted.',
    };
  }

  try {
    const registration = await workerRegistration();
    const { publicKey } = await fetchJson<{ publicKey: string }>(
      '/push/public-key'
    );
    if (!publicKey) throw new Error('Alert service did not return a public key.');

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    await fetchJson('/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({ subscription: subscription.toJSON() }),
    });
    setEnabled(true);
    const synced = await syncAlertContext(context);
    return {
      ok: true,
      message: synced
        ? 'Background alerts are on. Closing the tab will not stop them.'
        : 'Background alerts are on, but the Constitution context was not synced.',
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : 'Could not enable background alerts.',
    };
  }
}

export async function disableBackgroundAlerts(): Promise<{ ok: boolean; message: string }> {
  setEnabled(false);
  try {
    const subscription = await existingSubscription();
    if (subscription) {
      if (ALERTS_CONFIGURED) {
        await fetchJson('/push/unsubscribe', {
          method: 'POST',
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
      }
      await subscription.unsubscribe();
    }
    return { ok: true, message: 'Background alerts are off.' };
  } catch {
    return {
      ok: true,
      message: 'Background alerts are off on this device.',
    };
  }
}

export async function sendTestBackgroundAlert(): Promise<{
  ok: boolean;
  sent: number;
  message: string;
}> {
  if (!ALERTS_CONFIGURED) {
    return {
      ok: false,
      sent: 0,
      message: 'Background alerts are not configured in this deployment.',
    };
  }
  try {
    const result = await fetchJson<{ sent?: number; subscriptions?: number }>(
      '/test',
      { method: 'POST' }
    );
    const sent = result.sent ?? 0;
    return {
      ok: sent > 0,
      sent,
      message:
        sent > 0
          ? 'Test alert sent from the background service.'
          : 'The service has no push subscription yet. Enable background alerts first.',
    };
  } catch (error) {
    return {
      ok: false,
      sent: 0,
      message:
        error instanceof Error
          ? error.message
          : 'Could not reach the alert service.',
    };
  }
}
