import { useState } from 'react';
import { Loader2, Mail, UserRound, X } from 'lucide-react';
import {
  formatAuthError,
  signInGuest,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState<'google' | 'email' | 'guest' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogle = async () => {
    setError(null);
    setBusy('google');
    try {
      await signInWithGoogle();
      onAuthenticated();
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setBusy('guest');
    try {
      await signInGuest();
      onAuthenticated();
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }
    setBusy('email');
    try {
      if (mode === 'signup') {
        await signUpWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
      onAuthenticated();
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Obsidian"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="relative w-full max-w-[420px] rounded-3xl glass-panel-strong p-6 sm:p-7 shadow-[0_28px_70px_rgba(0,0,0,0.85)] animate-obsidian-in">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 p-2 rounded-full text-[#9CA3AF] hover:text-white hover:bg-white/[0.08]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mb-6">
          <p className="font-display text-[22px] font-semibold text-[#F5F5F7]">
            {mode === 'signin' ? 'Sign in to Obsidian' : 'Create your account'}
          </p>
          <p className="text-[12.5px] text-[#9CA3AF] mt-1">
            Sync playlists, EQ curves, followed artists, and 2027 resolutions in real time.
          </p>
        </div>

        {/* Google Sign-In */}
        <div className="space-y-2.5 mb-5">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleGoogle}
            className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-[#F5F5F7] text-[#08080A] text-[13px] font-semibold hover:bg-white transition-colors disabled:opacity-60"
          >
            {busy === 'google' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#08080A"
                  d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.4z"
                />
                <path
                  fill="#374151"
                  d="M12 22c2.8 0 5.1-.9 6.8-2.5l-3.2-2.5c-.9.6-2.1 1-3.6 1-2.8 0-5.1-1.9-5.9-4.4H2.7v2.6C4.4 19.6 7.9 22 12 22z"
                />
                <path
                  fill="#6B7280"
                  d="M6.1 13.6c-.2-.6-.3-1.1-.3-1.6s.1-1.1.3-1.6V7.8H2.7C2 9.1 1.6 10.5 1.6 12s.4 2.9 1.1 4.2l3.4-2.6z"
                />
                <path
                  fill="#111827"
                  d="M12 6c1.5 0 2.9.5 4 1.5l3-3C17.1 2.9 14.8 2 12 2 7.9 2 4.4 4.4 2.7 7.8l3.4 2.6C6.9 7.9 9.2 6 12 6z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={handleGuest}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-[13px] font-medium text-[#F5F5F7] transition-colors disabled:opacity-60"
          >
            {busy === 'guest' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserRound className="w-4 h-4" />
            )}
            <span>Continue as Guest</span>
          </button>
        </div>

        <div className="flex items-center gap-3 mb-5">
          <div className="h-px flex-1 bg-white/[0.08]" />
          <span className="text-[11px] text-[#6B7280]">or with email</span>
          <div className="h-px flex-1 bg-white/[0.08]" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-3">
          {mode === 'signup' && (
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name"
              aria-label="Display name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
            />
          )}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            aria-label="Email address"
            required
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            aria-label="Password"
            required
            minLength={6}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
          />

          {error && (
            <p role="alert" className="text-[12px] text-[#F5F5F7] bg-white/[0.07] border border-white/[0.15] rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy !== null}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] border border-white/[0.12] text-[13px] font-medium text-[#F5F5F7] transition-colors disabled:opacity-60"
          >
            {busy === 'email' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mail className="w-4 h-4" />
            )}
            <span>{mode === 'signin' ? 'Sign In' : 'Create Account'}</span>
          </button>
        </form>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
              setError(null);
            }}
            className="text-[12px] text-[#9CA3AF] hover:text-white transition-colors"
          >
            {mode === 'signin'
              ? "Don't have an account? Create one"
              : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>
    </div>
  );
}
