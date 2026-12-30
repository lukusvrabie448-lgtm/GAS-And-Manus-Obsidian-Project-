import { Bell, LogOut, MessageSquareText, UserCheck } from 'lucide-react';
import type { LyricsMode } from '../types/obsidian';

interface SettingsPageProps {
  isSignedIn: boolean;
  displayName: string;
  email: string;
  isAnonymous: boolean;
  lyricsMode: LyricsMode;
  browserNotifications: boolean;
  jamendoEnabled: boolean;
  onChangeLyricsMode: (mode: LyricsMode) => void;
  onToggleBrowserNotifications: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onReplayIntro: () => void;
}

export function SettingsPage({
  isSignedIn,
  displayName,
  email,
  isAnonymous,
  lyricsMode,
  browserNotifications,
  jamendoEnabled,
  onChangeLyricsMode,
  onToggleBrowserNotifications,
  onOpenAuth,
  onSignOut,
  onReplayIntro,
}: SettingsPageProps) {
  return (
    <div className="space-y-6 max-w-3xl animate-obsidian-in">
      <div>
        <h1 className="font-display text-[28px] font-semibold tracking-tight text-[#F5F5F7]">
          Settings
        </h1>
        <p className="text-[13px] text-[#9CA3AF] mt-1">
          Manage your Obsidian account, lyrics mode, and release alert preferences.
        </p>
      </div>

      {/* Account */}
      <section className="rounded-2xl glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-full bg-white/[0.08] flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4 text-[#F5F5F7]" />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                {isSignedIn ? displayName : 'Not signed in'}
              </p>
              <p className="text-[12px] text-[#9CA3AF] truncate">
                {isSignedIn
                  ? isAnonymous
                    ? 'Guest mode · Cloud Firestore sync active'
                    : email || 'Signed in with Google'
                  : 'Sign in to sync playlists, EQ settings, follows, and 2027 resolutions'}
              </p>
            </div>
          </div>

          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] text-[12.5px] font-medium text-[#F5F5F7] shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[12.5px] font-semibold shrink-0"
            >
              Sign in
            </button>
          )}
        </div>

        <div className="rounded-xl bg-[#0A0A0D] border border-white/[0.06] p-3.5 text-[11.5px] text-[#9CA3AF] leading-relaxed">
          Google Sign-In is ready immediately. To also use <strong className="text-[#D1D5DB]">Email/Password</strong> or <strong className="text-[#D1D5DB]">Anonymous Guest Mode</strong>, enable those providers in the Firebase Console under <span className="font-mono text-[#D1D5DB]">Authentication → Sign-in method</span>.
        </div>
      </section>

      {/* Lyrics Mode */}
      <section className="rounded-2xl glass-panel p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <MessageSquareText className="w-4 h-4 text-[#F5F5F7] mt-1 shrink-0" />
          <div>
            <p className="text-[14px] font-semibold text-[#F5F5F7]">Lyrics Mode</p>
            <p className="text-[12px] text-[#9CA3AF] mt-0.5">
              Choose how LRCLIB lyrics display when opening the Lyrics drawer.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07] shrink-0">
          {(['synced', 'plain', 'off'] as LyricsMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChangeLyricsMode(mode)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-medium capitalize transition-colors ${
                lyricsMode === mode
                  ? 'bg-white/[0.16] text-white'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </section>

      {/* Browser Notifications */}
      <section className="rounded-2xl glass-panel p-5 sm:p-6 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Bell className="w-4 h-4 text-[#F5F5F7] mt-1 shrink-0" />
          <div>
            <p className="text-[14px] font-semibold text-[#F5F5F7]">
              Desktop Drop Notifications
            </p>
            <p className="text-[12px] text-[#9CA3AF] mt-0.5">
              Trigger native browser alerts when a followed artist releases a new track.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={browserNotifications}
          aria-label="Toggle desktop drop notifications"
          onClick={onToggleBrowserNotifications}
          className={`relative w-11 h-6 rounded-full transition-colors shrink-0 border ${
            browserNotifications
              ? 'bg-[var(--obsidian-accent)] border-transparent'
              : 'bg-white/[0.08] border-white/[0.12]'
          }`}
        >
          <span
            className={`block w-4 h-4 rounded-full transition-transform duration-150 ${
              browserNotifications
                ? 'translate-x-6 bg-[#08080A]'
                : 'translate-x-1 bg-[#F5F5F7]'
            }`}
          />
        </button>
      </section>

      {/* Streaming Catalogs & 2027 */}
      <section className="rounded-2xl glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between text-[13px]">
          <span className="text-[#9CA3AF]">Primary stream source</span>
          <span className="text-[#F5F5F7] font-medium">Audius REST API v1</span>
        </div>
        <div className="flex items-center justify-between text-[13px]">
          <span className="text-[#9CA3AF]">Secondary catalog (Jamendo)</span>
          <span className="text-[#F5F5F7] font-medium">
            {jamendoEnabled ? 'Active' : 'Not configured (optional)'}
          </span>
        </div>
        <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
          <span className="text-[13px] text-[#9CA3AF]">2027 New Year’s experience</span>
          <button
            type="button"
            onClick={onReplayIntro}
            className="text-[12.5px] font-medium text-[#F5F5F7] hover:underline"
          >
            Replay 2027 Intro
          </button>
        </div>
      </section>

      {/* Keyboard shortcuts */}
      <section className="rounded-2xl glass-panel p-5 sm:p-6 space-y-3">
        <h2 className="font-display text-[16px] font-semibold text-[#F5F5F7]">
          Keyboard Shortcuts
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12.5px]">
          {[
            ['Space', 'Play / Pause'],
            ['Arrow Left / Right', 'Seek ±5 seconds'],
            ['M', 'Mute / Unmute'],
            ['L', 'Toggle Lyrics drawer'],
            ['E', 'Toggle Equalizer drawer'],
          ].map(([key, action]) => (
            <div
              key={key}
              className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#0A0A0D] border border-white/[0.06]"
            >
              <span className="text-[#9CA3AF]">{action}</span>
              <kbd className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/[0.08] text-[#F5F5F7]">
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
