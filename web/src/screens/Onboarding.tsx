import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  FileText,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { Brand, ThemeToggle } from '../components/AppShell';
import {
  Body,
  Button,
  Card,
  Eyebrow,
  Field,
  H1,
  H3,
  Input,
  ListRow,
  Select,
  Small,
  Stepper,
  SwitchRow,
  Tiny,
} from '../components/ui';
import { CURRENCIES, TIMEZONES } from '../core/data/constitution';
import { useStore } from '../core/store/useStore';

export default function Onboarding() {
  const navigate = useNavigate();
  const complete = useStore((x) => x.completeOnboarding);
  const updateProfile = useStore((x) => x.updateProfile);
  const s = useStore((x) => x.state);

  const [step, setStep] = useState(1);
  const [understand, setUnderstand] = useState(false);
  const [consent, setConsent] = useState(false);
  const [name, setName] = useState(s.profile.name);
  const [timezone, setTimezone] = useState(s.profile.timezone);
  const [currency, setCurrency] = useState(s.profile.currency);

  const finish = () => {
    complete({ name: name.trim(), timezone });
    updateProfile({ currency });
    navigate('/home', { replace: true });
  };

  return (
    <div className="relative flex min-h-full flex-col overflow-hidden bg-deep">
      <div className="pointer-events-none absolute inset-0 app-glow-a" />
      <div className="pointer-events-none absolute inset-0 app-glow-b" />

      <div className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 py-7">
        {step === 1 ? (
          <div className="flex items-center justify-between gap-3">
            <Brand />
            <ThemeToggle compact />
          </div>
        ) : (
          <Stepper step={step} labels={['Welcome', 'Consent', 'Set up']} />
        )}

        <div className="flex-1">
          {step === 1 ? (
            <div className="pt-6">
              <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-olive/20 via-greensoft/40 to-transparent ring-1 ring-olive/25">
                <img
                  src="/logo.png"
                  alt="PaceGuard logo"
                  className="h-20 w-20 rounded-2xl object-cover shadow-lg ring-1 ring-line2"
                />
              </div>
              <Eyebrow className="mt-8 text-center">
                Trading behaviour · made visible and auditable
              </Eyebrow>
              <H1 className="mt-2 text-center text-[2.1rem]">
                Notice the pattern before it becomes the story.
              </H1>
              <Body className="mx-auto mt-3 max-w-lg text-center">
                PaceGuard turns your own trading activity into plain evidence, so you
                can compare what you did with what you said you would do.
              </Body>
              <div className="mt-7 space-y-2">
                <ListRow
                  icon={ShieldCheck}
                  title="Commitments, not generic advice"
                  subtitle="Your Constitution is the standard. PaceGuard holds up the mirror."
                />
                <ListRow
                  icon={FileText}
                  title="Evidence before interpretation"
                  subtitle="Every insight shows the metric, the comparison and the confidence."
                />
                <ListRow
                  icon={UserRound}
                  title="Your agency, always"
                  subtitle="PaceGuard never places, blocks or recommends trades."
                />
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="pt-2">
              <Eyebrow>Consent & scope</Eyebrow>
              <H1 className="mt-2 text-[1.9rem]">Your data stays yours.</H1>
              <Body className="mt-2">
                PaceGuard reads the trading activity you choose to provide. It does
                not infer emotion, diagnose a condition, or predict outcomes.
              </Body>

              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                <Card flat className="border-line bg-panel/50">
                  <Eyebrow>What is used</Eyebrow>
                  <Body className="mt-1.5 text-[13px]">
                    Stakes, outcomes, timestamps, session duration and the reflections
                    you write. These are compared with your own baseline and the
                    commitments in your Constitution.
                  </Body>
                </Card>
                <Card flat className="border-line bg-panel/50">
                  <Eyebrow>What is never used</Eyebrow>
                  <Body className="mt-1.5 text-[13px]">
                    Emotion inference, personality scoring, diagnosis, trade
                    recommendations, or comparison with other users.
                  </Body>
                </Card>
              </div>

              <Card className="mt-4">
                <SwitchRow
                  label="I understand PaceGuard describes observable behaviour and is not financial or medical advice."
                  value={understand}
                  onChange={setUnderstand}
                />
                <div className="my-3 h-px bg-line" />
                <SwitchRow
                  label="I consent to local processing of my trading activity for behavioural reflection."
                  value={consent}
                  onChange={setConsent}
                />
              </Card>
              <Tiny className="mt-3">
                You can export or delete all data at any time from Profile. In local
                mode, nothing leaves this device.
              </Tiny>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="pt-2">
              <Eyebrow>Set up</Eyebrow>
              <H1 className="mt-2 text-[1.9rem]">
                How should PaceGuard address you?
              </H1>
              <Body className="mt-2">
                This stays on your device unless you choose to create an account.
              </Body>

              <Card className="mt-5">
                <div className="space-y-4">
                  <Field label="Display name">
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name or a preferred name"
                      maxLength={60}
                    />
                  </Field>
                  <Field
                    label="Timezone"
                    hint="Used to interpret daily limits and session boundaries."
                  >
                    <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                      {TIMEZONES.map((tz) => (
                        <option key={tz} value={tz} className="bg-panel">
                          {tz}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field
                    label="Currency"
                    hint="Display currency for commitments and activity."
                  >
                    <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c} className="bg-panel">
                          {c}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              </Card>
              <Small className="mt-3">
                Next you will write your first Trading Constitution. You can change
                every value later.
              </Small>
            </div>
          ) : null}
        </div>

        <div className="sticky bottom-0 mt-6 flex gap-2.5 border-t border-line bg-bg/90 py-4 backdrop-blur">
          {step > 1 ? (
            <Button variant="secondary" onClick={() => setStep(step - 1)} className="flex-1">
              <ChevronLeft className="h-4 w-4" />
              Back
            </Button>
          ) : null}
          {step < 3 ? (
            <Button
              onClick={() => setStep(step + 1)}
              disabled={step === 2 && !(understand && consent)}
              className="flex-1"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button onClick={finish} icon={Check} className="flex-1">
              Enter PaceGuard
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
