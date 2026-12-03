import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Cloud,
  Download,
  Info,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Divider,
  Eyebrow,
  Field,
  H1,
  Input,
  ListRow,
  PageHeader,
  Select,
  Small,
  SwitchRow,
  Tiny,
} from '../components/ui';
import { toast } from '../components/toast';
import { CURRENCIES, TIMEZONES } from '../core/data/constitution';
import { isSupabaseConfigured, supabase } from '../core/lib/supabase';
import {
  getDesktopPermission,
  requestDesktopPermission,
  sendDesktopNotification,
  type DesktopPermission,
} from '../core/lib/desktopNotify';
import { useTheme } from '../core/lib/theme';
import { useStore } from '../core/store/useStore';
import { fmtDate } from '../core/lib/format';

export default function Profile() {
  const navigate = useNavigate();
  const [theme, setTheme] = useTheme();
  const [notifyPerm, setNotifyPerm] = useState<DesktopPermission>(() => getDesktopPermission());
  const s = useStore((x) => x.state);
  const userId = useStore((x) => x.userId);
  const updateProfile = useStore((x) => x.updateProfile);
  const updateSettings = useStore((x) => x.updateSettings);
  const signOut = useStore((x) => x.signOut);
  const exportData = useStore((x) => x.exportData);
  const deleteAll = useStore((x) => x.deleteAll);

  const [name, setName] = useState(s.profile.name);
  const [timezone, setTimezone] = useState(s.profile.timezone);
  const [currency, setCurrency] = useState(s.profile.currency);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (supabase && userId) {
      void supabase.auth.getUser().then(({ data }) => {
        if (alive) setEmail(data.user?.email ?? null);
      });
    } else {
      setEmail(null);
    }
    return () => {
      alive = false;
    };
  }, [userId]);

  const initial = (name.trim().charAt(0) || 'P').toUpperCase();
  const engineVersion = s.analysis?.engineVersion ?? 'pg-engine-1.0.0';

  const save = () => {
    updateProfile({ name: name.trim(), timezone, currency });
    toast('Profile updated.');
  };

  const download = () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'paceguard-export.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('Export downloaded.');
  };

  const confirmDelete = () => {
    if (
      !window.confirm(
        'This removes your local Constitution, simulated activity, reflections and any synced snapshot. This cannot be undone.'
      )
    )
      return;
    void deleteAll().then(() => {
      toast('All data deleted.');
      navigate('/onboarding', { replace: true });
    });
  };

  return (
    <div>
      <PageHeader title="Profile" subtitle="Your data, your controls." />

      <Card hero>
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-line2 bg-panel3">
            <span className="font-display text-2xl font-bold text-olive">{initial}</span>
          </div>
          <div className="flex-1">
            <H1 className="text-[1.5rem]">{s.profile.name.trim() || 'Your profile'}</H1>
            <Small>
              {isSupabaseConfigured
                ? userId
                  ? email || 'Signed in'
                  : 'Supabase configured · not signed in'
                : 'Local mode'}
            </Small>
          </div>
          <Badge
            label={isSupabaseConfigured ? (userId ? 'Synced' : 'Local') : 'Local'}
            tone={userId ? 'ok' : 'neutral'}
          />
        </div>
        <Tiny className="mt-2.5">
          Onboarded {fmtDate(s.profile.consentAt)} · {s.constitutions.length} Constitution
          {s.constitutions.length === 1 ? '' : 's'} · {s.trades.length} trades
        </Tiny>
      </Card>

      <section className="mt-6">
        <Eyebrow>Account</Eyebrow>
        <div className="mt-2 space-y-2">
          {isSupabaseConfigured ? (
            userId ? (
              <ListRow
                icon={Cloud}
                title="Signed in"
                subtitle={email || 'Your snapshot syncs across devices.'}
                right={
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void signOut().then(() => {
                        toast('Signed out.');
                        navigate('/auth');
                      });
                    }}
                  >
                    Sign out
                  </Button>
                }
              />
            ) : (
              <ListRow
                icon={Cloud}
                title="Not signed in"
                subtitle="Sign in to sync your snapshot across devices."
                right={
                  <Button size="sm" onClick={() => navigate('/auth')}>
                    Sign in
                  </Button>
                }
              />
            )
          ) : (
            <ListRow
              icon={Smartphone}
              title="Local mode"
              subtitle="Add Supabase environment variables to enable optional accounts and sync."
              right={
                <Button size="sm" variant="secondary" onClick={() => navigate('/auth')}>
                  Details
                </Button>
              }
            />
          )}
          <ListRow
            icon={Cloud}
            title="Connect account or scenario"
            subtitle="Run labelled scenarios through the full behavioural loop."
            onClick={() => navigate('/connect')}
          />
        </div>
      </section>

      <section className="mt-6">
        <Eyebrow>Your details</Eyebrow>
        <Card className="mt-2">
          <div className="space-y-4">
            <Field label="Display name">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="How should PaceGuard address you?"
                maxLength={60}
              />
            </Field>
            <Field label="Timezone" hint="Used to interpret daily limits and session boundaries.">
              <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz} className="bg-panel">
                    {tz}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Currency" hint="Display currency for your commitments and activity.">
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c} className="bg-panel">
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Button icon={ShieldCheck} onClick={save}>
              Save changes
            </Button>
          </div>
        </Card>
      </section>

      <section className="mt-6">
        <Eyebrow>Preferences</Eyebrow>
        <Card className="mt-2">
          <SwitchRow
            label="Dark mode (optional)"
            value={theme === 'dark'}
            onChange={(v) => setTheme(v ? 'dark' : 'light')}
          />
          <Divider />
          <SwitchRow
            label="In-app behavioural prompts"
            value={s.settings.notifications}
            onChange={(v) => updateSettings({ notifications: v })}
          />
          <Tiny className="mt-1.5">
            Prompts are never blocked automatically. You can dismiss any reflection.
          </Tiny>
          {notifyPerm !== 'unsupported' ? (
            <>
              <Divider />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-semibold text-ink2">
                    Desktop pop-up alerts over MT5 / Deriv
                  </div>
                  <Tiny>
                    {notifyPerm === 'granted'
                      ? 'Enabled — PaceGuard notifications appear over active trading windows.'
                      : notifyPerm === 'denied'
                        ? 'Blocked in browser site permissions.'
                        : 'Allow browser notifications to receive PaceGuard OS pop-ups.'}
                  </Tiny>
                </div>
                {notifyPerm === 'granted' ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      sendDesktopNotification({
                        title: 'PaceGuard · Test alert',
                        body: 'Desktop alerts are working and will appear over MT5 or Deriv.',
                        tag: 'paceguard-profile-test',
                      });
                      toast('Test alert sent.');
                    }}
                  >
                    Test alert
                  </Button>
                ) : notifyPerm === 'default' ? (
                  <Button
                    size="sm"
                    icon={Bell}
                    onClick={() => {
                      void requestDesktopPermission().then((next) => {
                        setNotifyPerm(next);
                        if (next === 'granted') toast('Desktop alerts enabled.');
                      });
                    }}
                  >
                    Enable
                  </Button>
                ) : (
                  <Badge label="Blocked" tone="warn" />
                )}
              </div>
            </>
          ) : null}
        </Card>
      </section>

      <section className="mt-6">
        <Eyebrow>Data & privacy</Eyebrow>
        <div className="mt-2 space-y-2">
          <ListRow
            icon={Download}
            title="Export my data"
            subtitle="JSON snapshot of activity, events and reflections."
            onClick={download}
          />
          <ListRow
            icon={Trash2}
            danger
            title="Delete all data"
            subtitle="Local data and any synced snapshot."
            onClick={confirmDelete}
          />
        </div>
      </section>

      <section className="mt-6">
        <Eyebrow>About</Eyebrow>
        <Card className="mt-2">
          <ListRow
            icon={ShieldCheck}
            title="PaceGuard"
            subtitle="Personal risk guardrails for self-directed trading."
          />
          <Divider />
          <ListRow icon={Info} title="Engine" subtitle={`${engineVersion} · deterministic`} />
          <Divider />
          <ListRow
            icon={Info}
            title="Not financial or medical advice"
            subtitle="PaceGuard never places, blocks or recommends trades."
          />
        </Card>
      </section>

      <Tiny className="mt-5 text-center">Gbenga Oluwadahunsi</Tiny>
    </div>
  );
}
