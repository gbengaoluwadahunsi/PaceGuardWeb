import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Info, ShieldCheck, Trash2 } from 'lucide-react';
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
import { CURRENCIES, TIMEZONES } from '@sdk/data/constitution';
import { useTheme } from '../core/lib/theme';
import { useStore } from '../core/store/useStore';
import { fmtDate } from '@sdk/lib/format';
import { auditEventsCsv, sealAuditReport } from '@sdk/lib/auditReport';
import { buildAuditReportPdf } from '@sdk/lib/auditPdf';

export default function Profile() {
  const navigate = useNavigate();
  const [theme, setTheme] = useTheme();
  const s = useStore((x) => x.state);
  const updateProfile = useStore((x) => x.updateProfile);
  const exportData = useStore((x) => x.exportData);
  const deleteAll = useStore((x) => x.deleteAll);

  const [name, setName] = useState(s.profile.name);
  const [timezone, setTimezone] = useState(s.profile.timezone);
  const [currency, setCurrency] = useState(s.profile.currency);

  const initial = (name.trim().charAt(0) || 'P').toUpperCase();
  const engineVersion = s.analysis?.engineVersion ?? 'pg-engine-1.0.0';

  const save = () => {
    updateProfile({ name: name.trim(), timezone, currency });
    toast('Profile updated.');
  };

  const saveFile = (content: string | Uint8Array, filename: string, type: string) => {
    const blob = new Blob([content as BlobPart], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const download = () => {
    saveFile(exportData(), 'paceguard-export.json', 'application/json');
    toast('Export downloaded.');
  };

  const downloadAuditJson = async () => {
    const report = await sealAuditReport(s);
    saveFile(JSON.stringify(report, null, 2), 'paceguard-audit-report.json', 'application/json');
    toast('Broker audit report downloaded.');
  };

  const downloadAuditCsv = async () => {
    const report = await sealAuditReport(s);
    saveFile(auditEventsCsv(report), 'paceguard-audit-evidence.csv', 'text/csv');
    toast('Audit evidence CSV downloaded.');
  };

  const downloadAuditPdf = async () => {
    const report = await sealAuditReport(s);
    saveFile(buildAuditReportPdf(report), 'paceguard-audit-report.pdf', 'application/pdf');
    toast('Broker audit report PDF downloaded.');
  };

  const confirmDelete = () => {
    if (
      !window.confirm(
        'This removes your local Constitution, simulated activity and events. This cannot be undone.'
      )
    )
      return;
    void deleteAll().then(() => {
      toast('All data deleted.');
      navigate('/', { replace: true });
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
            <Small>Local mode · data stays in this browser unless exported</Small>
          </div>
          <Badge label="Local" tone="neutral" />
        </div>
        <Tiny className="mt-2.5">
          Started {fmtDate(s.profile.consentAt)} · {s.constitutions.length} Constitution
          {s.constitutions.length === 1 ? '' : 's'} · {s.trades.length} trades
        </Tiny>
      </Card>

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
        </Card>
      </section>

      <section className="mt-6">
        <Eyebrow>Data & privacy</Eyebrow>
        <div className="mt-2 space-y-2">
          <ListRow
            icon={Download}
            title="Download broker audit report (PDF)"
            subtitle="Readable PDF of commitments, flags, evidence, sessions and trade ledger with the integrity digest."
            onClick={() => void downloadAuditPdf()}
          />
          <ListRow
            icon={ShieldCheck}
            title="Download broker audit report (JSON)"
            subtitle="Versioned JSON record sealed with a SHA-256 integrity digest."
            onClick={() => void downloadAuditJson()}
          />
          <ListRow
            icon={Download}
            title="Download audit evidence CSV"
            subtitle="One row per evidence item, for compliance review."
            onClick={() => void downloadAuditCsv()}
          />
          <ListRow
            icon={Download}
            title="Export my data"
            subtitle="JSON snapshot of activity, events and Constitution."
            onClick={download}
          />
          <ListRow
            icon={Trash2}
            danger
            title="Delete all data"
            subtitle="Local data on this device."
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
