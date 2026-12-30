import {
  Gauge,
  Heart,
  ListMusic,
  Loader2,
  MessageSquareText,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/music';
import type { ActiveDrawer, Track } from '../types/obsidian';

interface PlayerDockProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isLiked: boolean;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  activeDrawer: ActiveDrawer;
  playbackRate: number;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleDrawer: (drawer: ActiveDrawer) => void;
  onOpenArtist: () => void;
}

export function PlayerDock({
  currentTrack,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  isMuted,
  isLiked,
  shuffle,
  repeatMode,
  activeDrawer,
  playbackRate,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleLike,
  onToggleShuffle,
  onCycleRepeat,
  onToggleDrawer,
  onOpenArtist,
}: PlayerDockProps) {
  const safeDuration = duration > 0 ? duration : currentTrack?.duration || 0;
  const pct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <footer
      aria-label="Audio player"
      className="fixed bottom-3 left-3 right-3 lg:left-[284px] lg:right-5 z-40 flex justify-center pointer-events-none"
    >
      <div className="pointer-events-auto w-full max-w-[1040px] rounded-[22px] glass-panel-strong shadow-[0_24px_60px_rgba(0,0,0,0.82)] px-3.5 sm:px-5 py-2.5">
        <div className="flex flex-row items-center gap-3 sm:gap-4">
          {/* Left: Artwork + Title/Artist/BPM + Heart */}
          <div className="flex items-center gap-3 min-w-0 flex-1 sm:flex-none sm:w-[230px] lg:w-[255px] shrink-0">
            <Artwork
              src={currentTrack?.coverUrl}
              alt={currentTrack?.title ?? 'Obsidian Player'}
              seed={currentTrack?.id ?? 'obsidian-dock'}
              className="w-10 h-10 sm:w-11 sm:h-11 shrink-0"
              rounded="rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[#F5F5F7] truncate leading-tight">
                {currentTrack ? currentTrack.title : 'Ready to play'}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5 text-[11.5px] text-[#9CA3AF] min-w-0">
                {currentTrack ? (
                  <button
                    type="button"
                    onClick={onOpenArtist}
                    className="truncate hover:text-white transition-colors"
                  >
                    {currentTrack.artistName}
                  </button>
                ) : (
                  <span className="truncate">Select a track</span>
                )}
                {currentTrack?.source === 'youtube' && (
                  <>
                    <span className="hidden sm:inline" aria-hidden="true">·</span>
                    <span className="hidden sm:inline font-mono text-[10px] shrink-0 text-[#D1D5DB]">
                      YouTube
                    </span>
                  </>
                )}
                {currentTrack?.bpm && (
                  <>
                    <span className="hidden sm:inline" aria-hidden="true">·</span>
                    <span className="hidden sm:inline font-mono text-[10px] tabular-nums shrink-0 text-[#D1D5DB]">
                      {currentTrack.bpm} BPM
                    </span>
                  </>
                )}
              </div>
            </div>

            {currentTrack && (
              <button
                type="button"
                onClick={onToggleLike}
                aria-label={isLiked ? 'Unlike track' : 'Like track'}
                className={`p-1.5 rounded-full transition-colors shrink-0 ${
                  isLiked ? 'text-[#F5F5F7]' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Heart className="w-4 h-4" fill={isLiked ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>

          {/* Mobile compact controls */}
          <div className="flex sm:hidden items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-9 h-9 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] flex items-center justify-center shrink-0"
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4" fill="currentColor" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" fill="currentColor" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="p-2 rounded-full text-[#D1D5DB] hover:text-white"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Center: Full Transport + Bottom Seek Bar (desktop/tablet) */}
          <div className="hidden sm:flex flex-1 flex-col items-center gap-1 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Toggle shuffle"
                aria-pressed={shuffle}
                className={`p-1.5 rounded-full transition-colors ${
                  shuffle ? 'text-[#F5F5F7] bg-white/[0.1]' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="p-1.5 rounded-full text-[#D1D5DB] hover:text-white transition-colors"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-10 h-10 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow-[0_0_24px_var(--obsidian-glow)] shrink-0"
              >
                {isBuffering ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4" fill="currentColor" />
                ) : (
                  <Play className="w-4 h-4 ml-0.5" fill="currentColor" />
                )}
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="p-1.5 rounded-full text-[#D1D5DB] hover:text-white transition-colors"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label={`Repeat mode: ${repeatMode}`}
                className={`p-1.5 rounded-full transition-colors ${
                  repeatMode !== 'off'
                    ? 'text-[#F5F5F7] bg-white/[0.1]'
                    : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-3.5 h-3.5" />
                ) : (
                  <Repeat className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="w-full max-w-[440px] flex items-center gap-2">
              <span className="font-mono text-[10px] tabular-nums text-[#9CA3AF] w-8 text-right shrink-0">
                {formatTime(currentTime)}
              </span>
              <div className="relative flex-1 flex items-center">
                <div className="w-full h-[3px] rounded-full bg-white/[0.14] overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-[var(--obsidian-accent)] transition-[width] duration-75"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={safeDuration || 1}
                  step={0.5}
                  value={Math.min(currentTime, safeDuration || 1)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek timeline"
                  className="obsidian-slider absolute inset-0 w-full opacity-0 hover:opacity-100 focus:opacity-100"
                />
              </div>
              <span className="font-mono text-[10px] tabular-nums text-[#9CA3AF] w-8 shrink-0">
                {formatTime(safeDuration)}
              </span>
            </div>
          </div>

          {/* Right: Monochrome visualizer ring badge + Utility Icons + Volume */}
          <div className="hidden sm:flex items-center justify-end gap-0.5 shrink-0 sm:w-[230px] lg:w-[265px]">
            <span
              aria-hidden="true"
              className={`mr-1.5 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-opacity ${
                isPlaying ? 'border-[#F5F5F7]/80 opacity-100' : 'border-white/25 opacity-60'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full bg-[#F5F5F7] ${
                  isPlaying ? 'animate-pulse' : 'opacity-40'
                }`}
              />
            </span>
            <button
              type="button"
              onClick={() => onToggleDrawer('lyrics')}
              title="Lyrics (L)"
              aria-label="Toggle lyrics drawer"
              aria-pressed={activeDrawer === 'lyrics'}
              className={`p-1.5 rounded-lg transition-colors ${
                activeDrawer === 'lyrics'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <MessageSquareText className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onToggleDrawer('eq')}
              title="Equalizer (E)"
              aria-label="Toggle equalizer drawer"
              aria-pressed={activeDrawer === 'eq'}
              className={`p-1.5 rounded-lg transition-colors ${
                activeDrawer === 'eq'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onToggleDrawer('speed')}
              title="Speed & Pitch"
              aria-label="Toggle speed and pitch drawer"
              aria-pressed={activeDrawer === 'speed'}
              className={`flex items-center gap-1 px-1.5 py-1.5 rounded-lg transition-colors ${
                activeDrawer === 'speed'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Gauge className="w-4 h-4" />
              {Math.abs(playbackRate - 1) > 0.01 && (
                <span className="font-mono text-[9.5px] tabular-nums">
                  {playbackRate.toFixed(2)}x
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onToggleDrawer('queue')}
              title="Queue"
              aria-label="Toggle queue drawer"
              aria-pressed={activeDrawer === 'queue'}
              className={`p-1.5 rounded-lg transition-colors ${
                activeDrawer === 'queue'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <ListMusic className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1 pl-1.5 ml-1 border-l border-white/[0.08]">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
                className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white transition-colors"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="obsidian-slider w-[64px]"
              />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
