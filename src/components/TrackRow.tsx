import { Heart, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/music';
import type { Track } from '../types/obsidian';

interface TrackRowProps {
  track: Track;
  index?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  onPlay: () => void;
  onToggleLike: () => void;
  onAddToPlaylist: () => void;
  onOpenArtist: () => void;
  onRemove?: () => void;
}

export function TrackRow({
  track,
  index,
  isCurrent,
  isPlaying,
  isLiked,
  onPlay,
  onToggleLike,
  onAddToPlaylist,
  onOpenArtist,
  onRemove,
}: TrackRowProps) {
  return (
    <div
      className={`group flex items-center gap-3 px-3 py-2 rounded-xl transition-colors ${
        isCurrent
          ? 'bg-white/[0.08] border border-white/[0.1]'
          : 'hover:bg-white/[0.04] border border-transparent'
      }`}
    >
      <div className="w-7 flex items-center justify-center shrink-0">
        {isCurrent && isPlaying ? (
          <button
            type="button"
            onClick={onPlay}
            aria-label={`Pause ${track.title}`}
            className="text-[#F5F5F7]"
          >
            <Pause className="w-3.5 h-3.5" fill="currentColor" />
          </button>
        ) : (
          <>
            <span className="font-mono text-[11.5px] tabular-nums text-[#6B7280] group-hover:hidden">
              {index !== undefined ? index + 1 : '·'}
            </span>
            <button
              type="button"
              onClick={onPlay}
              aria-label={`Play ${track.title}`}
              className="hidden group-hover:flex text-[#F5F5F7]"
            >
              <Play className="w-3.5 h-3.5 ml-0.5" fill="currentColor" />
            </button>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={onPlay}
        className="flex items-center gap-3 min-w-0 flex-1 text-left"
      >
        <Artwork
          src={track.coverUrl}
          alt={track.title}
          seed={track.id}
          className="w-10 h-10"
          rounded="rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-[#F5F5F7] truncate">{track.title}</p>
          <p className="text-[11.5px] text-[#9CA3AF] truncate">
            {track.genre}
            {track.bpm ? ` · ${track.bpm} BPM` : ''}
            {track.source === 'jamendo' ? ' · Jamendo' : ''}
            {track.source === 'youtube' ? ' · IFrame' : ''}
          </p>
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenArtist}
        className="hidden md:block text-[12px] text-[#9CA3AF] hover:text-white truncate max-w-[160px] transition-colors"
      >
        {track.artistName}
      </button>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleLike}
          aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
          className={`p-1.5 rounded-lg transition-colors ${
            isLiked
              ? 'text-[#F5F5F7]'
              : 'text-[#6B7280] opacity-0 group-hover:opacity-100 hover:text-white'
          }`}
        >
          <Heart className="w-3.5 h-3.5" fill={isLiked ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          onClick={onAddToPlaylist}
          aria-label={`Add ${track.title} to playlist`}
          className="p-1.5 rounded-lg text-[#6B7280] opacity-0 group-hover:opacity-100 hover:text-white transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${track.title}`}
            className="p-1.5 rounded-lg text-[#6B7280] opacity-0 group-hover:opacity-100 hover:text-white transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
        <span className="font-mono text-[11.5px] tabular-nums text-[#9CA3AF] w-11 text-right">
          {formatTime(track.duration)}
        </span>
      </div>
    </div>
  );
}
