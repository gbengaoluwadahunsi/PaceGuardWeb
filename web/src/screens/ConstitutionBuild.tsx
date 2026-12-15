import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, Minus, Plus, ShieldCheck } from 'lucide-react';
import {
  Body,
  Button,
  Card,
  Divider,
  Eyebrow,
  Field,
  H1,
  H3,
  Input,
  PageHeader,
  Row,
  Small,
  Stepper,
  TextArea,
  Tiny,
} from '../components/ui';
import { toast } from '../components/toast';
import { buildRules, DEFAULT_COMMITMENTS, isCoreCommitment, ruleMeta } from '../core/data/constitution';
import { getActiveConstitution, useStore } from '../core/store/useStore';
import { money, round2 } from '../core/lib/format';
import type { Commitments } from '../core/types';

function NumRow({
  label,
  hint,
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  suffix = '',
  display,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  display?: string;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, round2(n)));
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="flex-1">
        <div className="text-[13.5px] font-bold text-ink">{label}</div>
        {hint ? <div className="mt-0.5 text-[12px] leading-4 text-muted">{hint}</div> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          onClick={() => onChange(clamp(value - step))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line2 bg-panel3 text-ink transition hover:bg-panelhi"
          aria-label={`Decrease ${label}`}
        >
          <Minus className="h-4 w-4" />
        </button>
        <div className="min-w-[64px] text-center font-display text-sm font-bold text-ink">
          {display ?? `${round2(value)}${suffix}`}
        </div>
        <button
          onClick={() => onChange(clamp(value + step))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line2 bg-panel3 text-ink transition hover:bg-panelhi"
          aria-label={`Increase ${label}`}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function RiskPicker({
  value,
  onChange,
  currency,
  stakeUnit,
}: {
  value: number;
  onChange: (v: number) => void;
  currency: string;
  stakeUnit?: string;
}) {
  const isLots = stakeUnit === 'lots';
  const presets = isLots ? [0.01, 0.05, 0.1, 0.5, 1] : [1, 2, 5, 10];
  const text = (n: number) => (isLots ? `${round2(n)} lots` : money(n, currency));
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => {
          const on = value === preset;
          return (
            <button
              key={preset}
              onClick={() => onChange(preset)}
              className={
                on
                  ? 'rounded-xl border border-olive bg-olive px-4 py-2 font-display text-sm font-bold text-onolive'
                  : 'rounded-xl border border-line2 bg-panel3 px-4 py-2 font-display text-sm font-bold text-ink transition hover:border-line3'
              }
            >
              {text(preset)}
            </button>
          );
        })}
      </div>
      <div className="mt-3">
        <NumRow
          label={isLots ? 'Maximum volume per trade' : 'Maximum stake per trade'}
          hint={
            isLots
              ? 'MT5 positions are sized in lots. A commitment, not a target.'
              : 'A commitment, not a target.'
          }
          value={value}
          onChange={onChange}
          min={isLots ? 0.01 : 0.5}
          max={isLots ? 50 : 100}
          step={isLots ? 0.01 : 0.5}
          display={text(value)}
        />
      </div>
    </div>
  );
}

export default function ConstitutionBuild() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const from = params.get('from');
  const s = useStore((x) => x.state);
  const activate = useStore((x) => x.activateConstitution);
  const active = getActiveConstitution(s);

  const [step, setStep] = useState(1);
  const [name, setName] = useState(from === 'active' && active ? active.name : 'My Trading Constitution');
  const [intent, setIntent] = useState(from === 'active' && active ? active.intent : '');
  const [c, setC] = useState<Commitments>({
    ...(from === 'active' && active ? active.commitments : DEFAULT_COMMITMENTS),
  });

  const set = (patch: Partial<Commitments>) => setC((prev) => ({ ...prev, ...patch }));
  const rules = buildRules(c);
  const cur = s.profile.currency;
  const stakeUnit = s.deriv?.platform === 'mt5' ? 'lots' : undefined;
  const coreRules = rules.filter((r) => isCoreCommitment(r.type));
  const patternRules = rules.filter((r) => !isCoreCommitment(r.type));

  const finish = () => {
    const created = activate({
      name: name.trim() || 'My Trading Constitution',
      intent: intent.trim(),
      commitments: c,
    });
    if (created) {
      toast(`Version ${created.version} activated.`);
      navigate('/constitution', { replace: true });
    } else {
      toast('Check your Constitution values and try again.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Build a Constitution"
        subtitle="A deliberate pre-session agreement — personal or broker-managed."
      />
      <Stepper step={step} labels={['Limits', 'Pace & pause', 'Review']} />

      {step === 1 ? (
        <Card>
          <Eyebrow>Risk boundaries</Eyebrow>
          <H3 className="mt-1">How much are you willing to put at risk per trade?</H3>
          <Small className="mt-1">
            This is a commitment, not a target. It anchors the rest of your Constitution.
          </Small>
          <div className="mt-4">
            <RiskPicker
              value={c.maxStake}
              onChange={(v) => set({ maxStake: v })}
              currency={cur}
              stakeUnit={stakeUnit}
            />
          </div>
          <Divider />
          <NumRow
            label="Daily loss limit"
            hint="The net result at which you choose to stop for the day."
            value={c.dailyLossLimit}
            onChange={(v) => set({ dailyLossLimit: v })}
            min={1}
            max={1000}
            display={money(c.dailyLossLimit, cur)}
          />
        </Card>
      ) : null}

      {step === 2 ? (
        <Card>
          <Eyebrow>Pace & pause</Eyebrow>
          <H3 className="mt-1">Set the pace you want to keep.</H3>
          <Small className="mt-1">
            These thresholds describe observable activity. They never block a trade
            automatically.
          </Small>
          <div className="mt-2">
            <NumRow
              label="Maximum trades per hour"
              hint="Rolling 60-minute window."
              value={c.maxTradesPerHour}
              onChange={(v) => set({ maxTradesPerHour: v })}
              min={1}
              max={100}
              suffix=" / hour"
            />
            <Divider />
            <NumRow
              label="Pause after consecutive losses"
              hint="A prompt to step back, not an automatic block."
              value={c.lossStreak}
              onChange={(v) => set({ lossStreak: v })}
              min={1}
              max={20}
              suffix=" losses"
            />
            <Divider />
            <NumRow
              label="Post-loss stake escalation"
              hint="How much larger a stake may be after a loss before it is flagged."
              value={c.stakeRatio}
              onChange={(v) => set({ stakeRatio: v })}
              min={1}
              max={10}
              step={0.5}
              suffix="×"
            />
            <Divider />
            <NumRow
              label="Minimum re-entry gap"
              hint="Time after a loss before the next trade feels deliberate."
              value={c.minReentrySeconds}
              onChange={(v) => set({ minReentrySeconds: v })}
              min={0}
              max={3600}
              step={15}
              suffix="s"
            />
            <Divider />
            <NumRow
              label="Planned session length"
              hint="A soft boundary for a single sitting."
              value={c.maxSessionMinutes}
              onChange={(v) => set({ maxSessionMinutes: v })}
              min={5}
              max={480}
              step={5}
              suffix=" min"
            />
          </div>
        </Card>
      ) : null}

      {step === 3 ? (
        <>
          <Card>
            <Eyebrow>Name this version</Eyebrow>
            <H1 className="mt-1.5 text-[1.5rem]">Make it yours.</H1>
            <div className="mt-4 space-y-3">
              <Field label="Constitution name">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Trading Constitution"
                  maxLength={80}
                />
              </Field>
              <Field
                label="Intent (optional)"
                hint="One sentence you want to remember before a session."
              >
                <TextArea
                  value={intent}
                  onChange={(e) => setIntent(e.target.value)}
                  placeholder="I want to trade deliberately, not to recover losses."
                  maxLength={240}
                />
              </Field>
            </div>
          </Card>

          <Card className="mt-4">
            <Eyebrow>Review</Eyebrow>
            <H3 className="mt-1">
              {coreRules.length} commitments + {patternRules.length} automatic checks
            </H3>
            <Tiny className="mt-1">
              Only the {coreRules.length} commitments can be breached. The {patternRules.length}{' '}
              automatic checks are context and never count as breaches.
            </Tiny>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {coreRules.map((r) => {
                const m = ruleMeta(r, cur, stakeUnit);
                return (
                  <div key={r.id} className="flex-1 basis-[47%] rounded-xl border border-line bg-panel2 p-3">
                    <div className="text-[10px] font-bold uppercase leading-4 tracking-[0.12em] text-muted">
                      {m.label}
                    </div>
                    <div className="mt-0.5 font-display text-[17px] font-bold text-ink">
                      {m.value}
                    </div>
                    <div className="text-[11px] leading-4 text-muted">{m.note}</div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
              Automatic checks
            </div>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {patternRules.map((r) => {
                const m = ruleMeta(r, cur, stakeUnit);
                return (
                  <div key={r.id} className="flex-1 basis-[47%] rounded-xl border border-line bg-panel2/60 p-3">
                    <div className="text-[10px] font-bold uppercase leading-4 tracking-[0.12em] text-muted">
                      {m.label}
                    </div>
                    <div className="mt-0.5 font-display text-[17px] font-bold text-ink">
                      {m.value}
                    </div>
                    <div className="text-[11px] leading-4 text-muted">{m.note}</div>
                  </div>
                );
              })}
            </div>
            <Tiny className="mt-2.5">
              Activating a new version archives the previous one. Past behavioural events stay
              linked to the version that was active when they were detected.
            </Tiny>
          </Card>
        </>
      ) : null}

      <div className="mt-4 flex gap-2.5">
        {step > 1 ? (
          <Button variant="secondary" className="flex-1" onClick={() => setStep(step - 1)}>
            <ChevronLeft className="h-4 w-4" />
            Back
          </Button>
        ) : null}
        {step < 3 ? (
          <Button className="flex-1" onClick={() => setStep(step + 1)}>
            Continue
          </Button>
        ) : (
          <Button className="flex-1" icon={ShieldCheck} onClick={finish}>
            Activate Constitution
          </Button>
        )}
      </div>

      <Row className="mt-3 justify-center">
        <Small>You can build a new version at any time. Nothing is locked in.</Small>
      </Row>
    </div>
  );
}
