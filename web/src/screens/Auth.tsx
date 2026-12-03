import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Cloud, Lock, Mail, ShieldCheck, UserRound } from 'lucide-react';
import {
  Body,
  Button,
  Card,
  Divider,
  Eyebrow,
  Field,
  H1,
  Input,
  PageHeader,
  Small,
  Tiny,
} from '../components/ui';
import { toast } from '../components/toast';
import { isSupabaseConfigured, supabase } from '../core/lib/supabase';
import { useStore } from '../core/store/useStore';

type Mode = 'signin' | 'signup';

export default function Auth() {
  const navigate = useNavigate();
  const setUser = useStore((x) => x.setUser);
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (!supabase) return;
    setBusy(true);
    setError('');
    const cleanEmail = email.trim();
    try {
      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { display_name: name.trim() } },
        });
        if (err) throw err;
        if (data.session && data.user) {
          await setUser(data.user.id);
          toast('Account created.');
          navigate('/home', { replace: true });
        } else {
          setSent(true);
        }
      } else {
        const { data, error: err } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (err) throw err;
        if (data.user) await setUser(data.user.id);
        toast('Signed in.');
        navigate('/home', { replace: true });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Authentication failed.';
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  if (!isSupabaseConfigured) {
    return (
      <div>
        <PageHeader title="Account" subtitle="Optional sync across devices." />
        <Card hero>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-panel3">
              <Cloud className="h-5 w-5 text-olive" />
            </div>
            <div>
              <H1 className="text-[1.4rem]">Local mode is active</H1>
              <Small>Everything stays in this browser.</Small>
            </div>
          </div>
          <Body className="mt-3">
            PaceGuard works fully offline. Accounts and cross-device sync are optional. To enable
            them, set <span className="font-mono text-ink">VITE_SUPABASE_URL</span> and{' '}
            <span className="font-mono text-ink">VITE_SUPABASE_ANON_KEY</span> in{' '}
            <span className="font-mono text-ink">web/.env</span>, then restart the dev server.
          </Body>
          <Divider />
          <Tiny>
            Browser data can be cleared by the user at any time. Export your data from Profile.
          </Tiny>
          <Button className="mt-3" icon={ArrowRight} onClick={() => navigate('/home')}>
            Continue in local mode
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Account" subtitle="Optional sync across devices." />

      <Card hero>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-panel3">
            <ShieldCheck className="h-5 w-5 text-olive" />
          </div>
          <div>
            <H1 className="text-[1.4rem]">
              {mode === 'signin' ? 'Welcome back' : 'Create an account'}
            </H1>
            <Small>Sync your Constitution and reflections.</Small>
          </div>
        </div>

        {sent ? (
          <div className="mt-4 rounded-xl border border-ok/35 bg-panel2 p-3.5">
            <Small className="text-ink">
              Check your inbox to confirm your email, then sign in.
            </Small>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2.5"
              onClick={() => {
                setSent(false);
                setMode('signin');
              }}
            >
              Back to sign in
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {mode === 'signup' ? (
              <Field label="Display name">
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="How should PaceGuard address you?"
                    maxLength={60}
                    className="pl-9"
                  />
                </div>
              </Field>
            ) : null}
            <Field label="Email">
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="pl-9"
                />
              </div>
            </Field>
            <Field label="Password" hint="At least 6 characters.">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="pl-9"
                />
              </div>
            </Field>
            {error ? (
              <div className="rounded-lg border border-attention/35 bg-panel3 p-2.5 text-[12px] leading-4 text-attention">
                {error}
              </div>
            ) : null}
            <Button
              className="w-full"
              onClick={submit}
              disabled={busy || !email.trim() || password.length < 6}
            >
              {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
            </Button>
            <Eyebrow className="text-center">
              {mode === 'signin' ? 'New here?' : 'Already have an account?'}
            </Eyebrow>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin');
                setError('');
              }}
            >
              {mode === 'signin' ? 'Create an account' : 'Sign in instead'}
            </Button>
          </div>
        )}
      </Card>

      <Button variant="ghost" className="mt-3 w-full" onClick={() => navigate('/home')}>
        Continue without an account
      </Button>
    </div>
  );
}
