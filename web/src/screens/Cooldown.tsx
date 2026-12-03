import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PauseCircle } from 'lucide-react';
import {
  Body,
  Button,
  Card,
  EmptyState,
  Eyebrow,
  H1,
  H3,
  MetricLine,
  PageHeader,
  ProgressRing,
  Tiny,
} from '../components/ui';
import { toast } from '../components/toast';
import {
  getActiveCooldown,
  getLatestCooldown,
  useStore,
} from '../core/store/useStore';
import { fmtDateTime, mmss } from '../core/lib/format';

export default function Cooldown() {
  const navigate = useNavigate();
  const s = useStore((x) => x.state);
  const endCooldown = useStore((x) => x.endCooldown);
  const startCooldown = useStore((x) => x.startCooldown);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const active = getActiveCooldown(s);
  const latest = getLatestCooldown(s);

  const start = () => {
    startCooldown(10, 'Voluntary pause from the cooldown screen');
    toast('A 10-minute pause started.');
  };

  return (
    <div>
      <PageHeader title="Pause" subtitle="A commitment you can end at any time." />

      {active ? (
        <>
          <Card hero>
            <div className="flex flex-col items-center">
              <ProgressRing
                progress={
                  active.minutes > 0
                    ? Math.max(
                        0,
                        Math.min(
                          1,
                          (new Date(active.endsAt).getTime() - now) / (active.minutes * 60000)
                        )
                      )
                    : 0
                }
                size={196}
                stroke={11}
              >
                <span className="font-display text-[2.5rem] font-bold tracking-[-0.03em] text-ink">
                  {mmss(Math.max(0, (new Date(active.endsAt).getTime() - now) / 1000))}
                </span>
                <span className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                  remaining
                </span>
              </ProgressRing>
              <H1 className="mt-4 text-center text-[1.8rem]">A pause you chose.</H1>
              <Body className="mt-1.5 text-center">{active.reason}</Body>
              <Tiny className="mt-1">Ends {fmtDateTime(active.endsAt)}</Tiny>
            </div>

            <div className="mt-5 flex gap-2.5">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  endCooldown(active.id);
                  toast('Pause ended.');
                }}
              >
                End pause
              </Button>
              <Button className="flex-1" onClick={() => navigate('/home')}>
                Back to Home
              </Button>
            </div>
          </Card>
          <Tiny className="mt-3 text-center">
            PaceGuard does not lock your account or block trading. A pause is a voluntary
            commitment.
          </Tiny>
        </>
      ) : (
        <>
          <EmptyState
            icon={PauseCircle}
            title="No pause in progress"
            text="A pause creates a deliberate gap between a behavioural prompt and the next decision. It is always optional."
            action={<Button icon={PauseCircle} onClick={start}>Start a 10-minute pause</Button>}
          />

          {latest ? (
            <Card className="mt-5">
              <Eyebrow>Most recent pause</Eyebrow>
              <H3 className="mt-1">{latest.reason}</H3>
              <div className="mt-2">
                <MetricLine k="Planned length" v={`${latest.minutes} min`} />
                <MetricLine k="Started" v={fmtDateTime(latest.startedAt)} />
                <MetricLine k="Status" v={latest.status} />
              </div>
              <Button variant="secondary" className="mt-3" onClick={start}>
                Start another pause
              </Button>
            </Card>
          ) : null}

          <Tiny className="mt-4 text-center">
            Behavioural observation, not financial or medical advice.
          </Tiny>
        </>
      )}
    </div>
  );
}
