import { useEffect, useMemo, useRef } from 'react';
import {
  Gauge,
  ListMusic,
  MessageSquareText,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { Artwork } from './Artwork';
import { findActiveLrcIndex, parseLrc } from '../utils/lrc';
import {
  EQ_LABELS,
  EQ_PRESETS,
  formatTime,
  SPEED_PRESETS,
} from '../utils/music';
import type {
  ActiveDrawer,
  AudioSettings,
  EqPresetName,
  LyricsMode,
  LyricsResponse,
  Track,
} from '../types/obsidian';

interface AudioDrawersProps {
  activeDrawer: ActiveDrawer;
  onClose: () => void;
  onSwitchDrawer: (drawer: ActiveDrawer) => void;
  audioSettings: AudioSettings;
  onUpdateEqBand: (index: number, value: number) => void;
  onSelectEqPreset: (preset: Exclude<EqPresetName, 'Custom'>) => void;
  onToggleEqEnabled: () => void;
  onResetEq: () => void;
  onUpdateSpeed: (rate: number, preservesPitch?: boolean, reverb?: number) => void;
  onTogglePreservePitch: () => void;
  onUpdateReverb: (mix: number) => void;
  currentTrack: Track | null;
  currentTime: number;
  lyricsMode: LyricsMode;
  onChangeLyricsMode: (mode: LyricsMode) => void;
  lyricsData: LyricsResponse | null;
  lyricsLoading: boolean;
  onSeek: (time: number) => void;
  queue: Track[];
  onPlayQueueTrack: (track: Track, index: number) => void;
  onRemoveQueueItem: (index: number) => void;
  onClearQueue: () => void;
}

export function AudioDrawers({
  activeDrawer,
  onClose,
  onSwitchDrawer,
  audioSettings,
  onUpdateEqBand,
  onSelectEqPreset,
  onToggleEqEnabled,
  onResetEq,
  onUpdateSpeed,
  onTogglePreservePitch,
  onUpdateReverb,
  currentTrack,
  currentTime,
  lyricsMode,
  onChangeLyricsMode,
  lyricsData,
  lyricsLoading,
  onSeek,
  queue,
  onPlayQueueTrack,
  onRemoveQueueItem,
  onClearQueue,
}: AudioDrawersProps) {
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const parsedLrc = useMemo(() => {
    if (!lyricsData?.syncedLyrics) return [];
    return parseLrc(lyricsData.syncedLyrics);
  }, [lyricsData?.syncedLyrics]);

  const activeLrcIndex = useMemo(
    () => findActiveLrcIndex(parsedLrc, currentTime),
    [parsedLrc, currentTime]
  );

  useEffect(() => {
    if (activeDrawer === 'lyrics' && lyricsMode === 'synced' && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeDrawer, lyricsMode, activeLrcIndex]);

  if (activeDrawer === 'none') return null;

  const tabs: Array<{ id: ActiveDrawer; label: string; icon: typeof SlidersHorizontal }> = [
    { id: 'lyrics', label: 'Lyrics', icon: MessageSquareText },
    { id: 'eq', label: 'EQ', icon: SlidersHorizontal },
    { id: 'speed', label: 'Speed', icon: Gauge },
    { id: 'queue', label: 'Queue', icon: ListMusic },
  ];

  const presetNames = Object.keys(EQ_PRESETS) as Array<Exclude<EqPresetName, 'Custom'>>;

  return (
    <aside
      aria-label="Audio controls drawer"
      className="fixed top-3 right-3 bottom-[106px] sm:bottom-[92px] z-30 w-[min(390px,calc(100vw-1.5rem))] rounded-2xl glass-panel-strong shadow-[0_24px_60px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden animate-obsidian-in"
    >
      {/* Tab switcher header */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-3 border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeDrawer === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSwitchDrawer(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white/[0.14] text-white'
                    : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close drawer"
          className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.07]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto obsidian-scroll p-5">
        {activeDrawer === 'eq' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">
                  10-Band Equalizer
                </h2>
                <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                  Real-time biquad filter curve · {audioSettings.eqPreset}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onResetEq}
                  title="Reset EQ"
                  aria-label="Reset equalizer to flat"
                  className="p-2 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.07] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onToggleEqEnabled}
                  aria-pressed={audioSettings.eqEnabled}
                  className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium border transition-colors whitespace-nowrap ${
                    audioSettings.eqEnabled
                      ? 'bg-[var(--obsidian-accent)] text-[#08080A] border-transparent'
                      : 'bg-white/[0.04] text-[#9CA3AF] border-white/[0.1]'
                  }`}
                >
                  {audioSettings.eqEnabled ? 'On' : 'Bypass'}
                </button>
              </div>
            </div>

            {currentTrack?.source === 'youtube' && (
              <div className="rounded-xl bg-white/[0.04] border border-white/[0.1] px-3.5 py-2.5 text-[11.5px] text-[#D1D5DB] leading-relaxed">
                YouTube IFrame tracks play natively inside the browser. Play/pause, seek, volume, and speed work normally; 10-band EQ applies to Audius and Jamendo streams.
              </div>
            )}

            {/* Preset chips */}
            <div className="flex flex-wrap gap-1.5">
              {presetNames.map((preset) => {
                const active = audioSettings.eqPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSelectEqPreset(preset)}
                    className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors border whitespace-nowrap ${
                      active
                        ? 'bg-white/[0.14] text-white border-white/[0.22]'
                        : 'bg-white/[0.03] text-[#9CA3AF] border-white/[0.07] hover:text-white hover:bg-white/[0.07]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
              {audioSettings.eqPreset === 'Custom' && (
                <span className="px-3 py-1.5 rounded-lg text-[11.5px] font-medium bg-white/[0.14] text-white border border-white/[0.22]">
                  Custom
                </span>
              )}
            </div>

            {/* 10 Vertical Sliders */}
            <div
              className={`rounded-2xl bg-[#0A0A0D] border border-white/[0.07] p-3.5 transition-opacity ${
                audioSettings.eqEnabled ? 'opacity-100' : 'opacity-45'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono text-[#6B7280] mb-2 px-1">
                <span>Range: −12 dB to +12 dB</span>
                <span>0 dB neutral center</span>
              </div>
              <div className="grid grid-cols-10 gap-0.5 items-center justify-items-center">
                {audioSettings.eqBands.map((gain, idx) => (
                  <div key={EQ_LABELS[idx]} className="flex flex-col items-center gap-1.5">
                    <span className="font-mono text-[9.5px] tabular-nums text-[#D1D5DB]">
                      {gain > 0 ? `+${gain}` : gain}
                    </span>
                    <div className="eq-slider-wrap">
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={gain}
                        onChange={(e) => onUpdateEqBand(idx, Number(e.target.value))}
                        aria-label={`${EQ_LABELS[idx]} gain`}
                        className="obsidian-slider eq-slider-vertical"
                      />
                    </div>
                    <span className="font-mono text-[9px] text-[#9CA3AF]">
                      {EQ_LABELS[idx].replace('Hz', '').replace('kHz', 'k')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-[11.5px] text-[#6B7280]">
              Adjustments update live in the Web Audio graph and sync to your Obsidian account.
            </p>
          </div>
        )}

        {activeDrawer === 'speed' && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">
                Speed, Pitch & Reverb
              </h2>
              <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                Shape tempo, tape pitch shift, and procedural hall reverb.
              </p>
            </div>

            {currentTrack?.source === 'youtube' && (
              <div className="rounded-xl bg-white/[0.04] border border-white/[0.1] px-3.5 py-2.5 text-[11.5px] text-[#D1D5DB] leading-relaxed">
                YouTube IFrame playback snaps to 0.5x–2.0x speed. Pitch lock and hall reverb apply only to Audius and Jamendo streams.
              </div>
            )}

            {/* Playback speed */}
            <div className="space-y-3 rounded-2xl bg-[#0A0A0D] border border-white/[0.07] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-medium text-[#F5F5F7]">Playback Speed</span>
                <span className="font-mono text-[14px] font-semibold tabular-nums text-[#F5F5F7]">
                  {audioSettings.playbackRate.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={audioSettings.playbackRate}
                onChange={(e) => onUpdateSpeed(Number(e.target.value))}
                aria-label="Playback speed"
                className="obsidian-slider w-full"
              />
              <div className="flex justify-between font-mono text-[10px] text-[#6B7280]">
                <span>0.50x</span>
                <span>1.00x</span>
                <span>2.00x</span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-2">
                {SPEED_PRESETS.map((preset) => {
                  const active = Math.abs(audioSettings.playbackRate - preset.rate) < 0.01;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        onUpdateSpeed(preset.rate, preset.preservesPitch, preset.reverb)
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[var(--obsidian-accent)] text-[#08080A] border-transparent'
                          : 'bg-white/[0.04] text-[#D1D5DB] border-white/[0.08] hover:bg-white/[0.09]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Preserve Pitch toggle */}
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#0A0A0D] border border-white/[0.07] p-4">
              <div>
                <p className="text-[13px] font-medium text-[#F5F5F7]">Preserve Pitch</p>
                <p className="text-[11.5px] text-[#9CA3AF] mt-0.5">
                  {audioSettings.preservesPitch
                    ? 'Clean tempo shift without altering vocals.'
                    : 'Analog tape shift for Slowed or Nightcore feel.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={audioSettings.preservesPitch}
                aria-label="Preserve pitch"
                onClick={onTogglePreservePitch}
                className={`relative w-11 h-6 rounded-full transition-colors shrink-0 border ${
                  audioSettings.preservesPitch
                    ? 'bg-[var(--obsidian-accent)] border-transparent'
                    : 'bg-white/[0.08] border-white/[0.12]'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full transition-transform duration-150 ${
                    audioSettings.preservesPitch
                      ? 'translate-x-6 bg-[#08080A]'
                      : 'translate-x-1 bg-[#F5F5F7]'
                  }`}
                />
              </button>
            </div>

            {/* Reverb mix */}
            <div className="space-y-3 rounded-2xl bg-[#0A0A0D] border border-white/[0.07] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[12.5px] font-medium text-[#F5F5F7]">Hall Reverb</span>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                    Procedural stereo convolution impulse
                  </p>
                </div>
                <span className="font-mono text-[13px] tabular-nums text-[#F5F5F7]">
                  {Math.round(audioSettings.reverbMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={audioSettings.reverbMix}
                onChange={(e) => onUpdateReverb(Number(e.target.value))}
                aria-label="Reverb wet dry mix"
                className="obsidian-slider w-full"
              />
              <button
                type="button"
                onClick={() => onUpdateSpeed(0.85, false, 0.42)}
                className="w-full py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.09] text-[12px] font-medium text-[#F5F5F7] transition-colors"
              >
                Apply Slowed + Reverb Preset
              </button>
            </div>
          </div>
        )}

        {activeDrawer === 'lyrics' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">Lyrics</h2>
              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]">
                {(['synced', 'plain', 'off'] as LyricsMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeLyricsMode(mode)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                      lyricsMode === mode
                        ? 'bg-white/[0.16] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {lyricsMode === 'off' ? (
              <div className="py-16 text-center space-y-2">
                <p className="text-[13.5px] font-medium text-[#F5F5F7]">Lyrics turned off</p>
                <p className="text-[12px] text-[#9CA3AF]">
                  Switch back to Synced or Plain above anytime.
                </p>
              </div>
            ) : !currentTrack ? (
              <div className="py-16 text-center">
                <p className="text-[13px] text-[#9CA3AF]">
                  Start playing a track to load online lyrics from LRCLIB.
                </p>
              </div>
            ) : lyricsLoading ? (
              <div className="space-y-3 pt-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-4 rounded-md obsidian-skeleton"
                    style={{ width: `${55 + ((i * 17) % 40)}%` }}
                  />
                ))}
              </div>
            ) : lyricsData?.instrumental ? (
              <div className="py-16 text-center space-y-2">
                <p className="text-[14px] font-medium text-[#F5F5F7]">Instrumental Track</p>
                <p className="text-[12px] text-[#9CA3AF]">No vocals listed on LRCLIB.</p>
              </div>
            ) : lyricsMode === 'synced' && parsedLrc.length > 0 ? (
              <div className="space-y-2.5 py-2">
                {parsedLrc.map((line, idx) => {
                  const isActive = idx === activeLrcIndex;
                  return (
                    <button
                      key={`${line.time}-${idx}`}
                      ref={isActive ? activeLineRef : undefined}
                      type="button"
                      onClick={() => onSeek(line.time)}
                      className={`w-full text-left py-1.5 px-2.5 rounded-lg transition-all duration-150 ${
                        isActive
                          ? 'text-[#F5F5F7] text-[16px] font-semibold bg-white/[0.06] scale-[1.01]'
                          : idx < activeLrcIndex
                            ? 'text-[#6B7280] text-[14px] hover:text-[#D1D5DB]'
                            : 'text-[#9CA3AF] text-[14px] hover:text-[#F5F5F7]'
                      }`}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            ) : (lyricsData?.plainLyrics || lyricsData?.syncedLyrics) ? (
              <div className="whitespace-pre-line text-[13.5px] leading-relaxed text-[#D1D5DB] py-2">
                {lyricsData.plainLyrics ||
                  parsedLrc.map((line) => line.text).join('\n')}
              </div>
            ) : (
              <div className="py-16 text-center space-y-2">
                <p className="text-[13.5px] font-medium text-[#F5F5F7]">
                  No lyrics found online
                </p>
                <p className="text-[12px] text-[#9CA3AF] max-w-[260px] mx-auto">
                  LRCLIB doesn’t have lyrics for “{currentTrack.title}” yet.
                </p>
              </div>
            )}
          </div>
        )}

        {activeDrawer === 'queue' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">
                Up Next
              </h2>
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={onClearQueue}
                  className="text-[11.5px] text-[#9CA3AF] hover:text-white transition-colors"
                >
                  Clear queue
                </button>
              )}
            </div>

            {currentTrack && (
              <div className="space-y-2">
                <p className="text-[11px] font-medium text-[#9CA3AF]">Now Playing</p>
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.06] border border-white/[0.1]">
                  <Artwork
                    src={currentTrack.coverUrl}
                    alt={currentTrack.title}
                    seed={currentTrack.id}
                    className="w-10 h-10"
                    rounded="rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold text-[#F5F5F7] truncate">
                      {currentTrack.title}
                    </p>
                    <p className="text-[11px] text-[#9CA3AF] truncate">
                      {currentTrack.artistName}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                    {formatTime(currentTrack.duration)}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <p className="text-[11px] font-medium text-[#9CA3AF] mb-1.5">
                Next in Queue · {queue.length}
              </p>
              {queue.length === 0 ? (
                <div className="py-10 text-center text-[12.5px] text-[#9CA3AF]">
                  Your queue is empty. Select any track to play.
                </div>
              ) : (
                queue.map((item, idx) => (
                  <div
                    key={`${item.source}-${item.id}-${idx}`}
                    className="group flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayQueueTrack(item, idx)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <Artwork
                        src={item.coverUrl}
                        alt={item.title}
                        seed={item.id}
                        className="w-9 h-9"
                        rounded="rounded-md"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium text-[#F5F5F7] truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#9CA3AF] truncate">
                          {item.artistName}
                        </p>
                      </div>
                    </button>
                    <span className="font-mono text-[10.5px] tabular-nums text-[#6B7280] group-hover:hidden">
                      {formatTime(item.duration)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveQueueItem(idx)}
                      aria-label={`Remove ${item.title} from queue`}
                      className="hidden group-hover:flex p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.08]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
