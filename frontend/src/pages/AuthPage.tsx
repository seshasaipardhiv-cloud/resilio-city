import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Eye, EyeOff } from 'lucide-react';
import { API } from '../utils/api';
import { Arrow, Sheet } from '../components/Atlas';
import { GlassPillTabs } from '../components/motion/GlassPillTabs';

interface Props {
  onSuccess: (token: string, user: any, role: 'user' | 'admin') => void;
  onBack: () => void;
}

const TABS = [
  { id: 'signin', label: 'Sign in' },
  { id: 'register', label: 'Register' },
];

export default function AuthPage({ onSuccess, onBack }: Props) {
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  const register = tab === 'register';

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fields = new FormData(e.currentTarget);
    const get = (name: string) => String(fields.get(name) ?? '');
    const identifier = get('identifier').trim();
    const email = get('email').trim();
    const password = get('password');
    const name = get('name').trim();
    const phone = get('phone').trim();

    if (register && !name) return setError('Enter your name.');
    if (register && password !== get('confirm')) return setError('Passwords do not match.');

    setBusy(true);
    setError('');
    const controller = new AbortController();
    active.current = controller;

    try {
      const endpoint = register ? 'register' : 'login';
      const body = register
        ? { email, password, name, phone }
        : { identifier, password };
      const { data } = await axios.post(`${API}/auth/${endpoint}`, body, {
        signal: controller.signal,
        timeout: 30000,
      });
      if (controller.signal.aborted) return;
      if (!data?.success || !data.token) {
        return setError(data?.message || 'Could not sign in. Please try again.');
      }
      const role: 'user' | 'admin' =
        data.role === 'admin' || data.user?.role === 'admin' ? 'admin' : 'user';
      const user =
        data.user ?? (role === 'admin' ? { username: identifier, role: 'admin' } : { email, name, phone });
      onSuccess(data.token, user, role);
    } catch (err: any) {
      if (!controller.signal.aborted) {
        setError(err.response?.data?.message || 'Could not reach the sign-in service. Try again.');
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <Sheet title={register ? 'Create account' : 'Sign in'} caption="Workspace" back={onBack}>
      <GlassPillTabs
        tabs={TABS}
        activeId={tab}
        theme="light"
        ariaLabel="Authentication mode"
        onChange={(id) => {
          if (busy) return;
          setTab(id as 'signin' | 'register');
          setError('');
          setShowPw(false);
          setShowConfirm(false);
        }}
        style={{ width: '100%', justifyContent: 'center' }}
      />
      <form key={tab} onSubmit={submit}>
        {register && (
          <label className="field" htmlFor="auth-name">
            Full name
            <input
              id="auth-name"
              name="name"
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              required
            />
          </label>
        )}
        {register ? (
          <label className="field" htmlFor="auth-email">
            Email
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              required
            />
          </label>
        ) : (
          <label className="field" htmlFor="auth-identifier">
            Email or username
            <input
              id="auth-identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="next"
              required
            />
          </label>
        )}
        {register && (
          <label className="field" htmlFor="auth-phone">
            Phone (optional)
            <input
              id="auth-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              enterKeyHint="next"
            />
          </label>
        )}
        <label className="field" htmlFor="auth-password">
          Password{register ? ' (at least 6 characters)' : ''}
          <div className="pw-wrap">
            <input
              id="auth-password"
              name="password"
              type={showPw ? 'text' : 'password'}
              autoComplete={register ? 'new-password' : 'current-password'}
              minLength={register ? 6 : undefined}
              enterKeyHint={register ? 'next' : 'done'}
              required
            />
            <button
              type="button"
              className="pw-toggle"
              aria-label={showPw ? 'Hide password' : 'Show password'}
              aria-pressed={showPw}
              onClick={() => setShowPw((v) => !v)}
            >
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>
        {register && (
          <label className="field" htmlFor="auth-confirm">
            Confirm password
            <div className="pw-wrap">
              <input
                id="auth-confirm"
                name="confirm"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                enterKeyHint="done"
                required
              />
              <button
                type="button"
                className="pw-toggle"
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                aria-pressed={showConfirm}
                onClick={() => setShowConfirm((v) => !v)}
              >
                {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
        )}
        {error && <p className="alert" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="primary">
          {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
          <Arrow />
        </button>
      </form>
    </Sheet>
  );
}
