import { useState } from 'react';
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  computeResolutionValue,
  formatResolutionMetric,
  STARTER_RESOLUTIONS,
} from '../utils/music';
import type { ResolutionItem, ResolutionType } from '../types/obsidian';

interface ResolutionsPageProps {
  resolutions: ResolutionItem[];
  stats: {
    totalMinutesListened: number;
    followsCount: number;
    genresCount: number;
    playlistsCount: number;
  };
  onReplayIntro: () => void;
  onAddResolution: (item: {
    type: ResolutionType;
    label: string;
    targetValue: number;
  }) => Promise<void> | void;
  onToggleCustomComplete: (item: ResolutionItem) => void;
  onDeleteResolution: (id: string) => void;
}

export function ResolutionsPage({
  resolutions,
  stats,
  onReplayIntro,
  onAddResolution,
  onToggleCustomComplete,
  onDeleteResolution,
}: ResolutionsPageProps) {
  const [newLabel, setNewLabel] = useState('');
  const [adding, setAdding] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newLabel.trim().slice(0, 100);
    if (!clean) return;
    setAdding(true);
    try {
      await onAddResolution({ type: 'custom', label: clean, targetValue: 1 });
      setNewLabel('');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6 animate-obsidian-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-[#9CA3AF] uppercase mb-1.5">
            2027 Audio Goals
          </p>
          <h1 className="font-display text-[30px] font-semibold tracking-tight text-[#F5F5F7]">
            Resolutions
          </h1>
          <p className="text-[13px] text-[#9CA3AF] mt-1">
            Live progress bars update automatically as you listen, follow artists, discover genres, and curate playlists.
          </p>
        </div>

        <button
          type="button"
          onClick={onReplayIntro}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[13px] font-medium text-[#F5F5F7] transition-colors w-fit whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Replay 2027 Intro</span>
        </button>
      </div>

      {/* Live summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Hours listened', value: (stats.totalMinutesListened / 60).toFixed(1) },
          { label: 'Artists followed', value: String(stats.followsCount) },
          { label: 'Genres explored', value: String(stats.genresCount) },
          { label: 'Playlists built', value: String(stats.playlistsCount) },
        ].map((metric) => (
          <div key={metric.label} className="rounded-2xl glass-panel p-4">
            <p className="text-[12px] text-[#9CA3AF]">{metric.label}</p>
            <p className="font-mono text-[26px] font-semibold tabular-nums text-[#F5F5F7] mt-1">
              {metric.value}
            </p>
          </div>
        ))}
      </div>

      {/* Resolution cards */}
      {resolutions.length === 0 ? (
        <div className="rounded-3xl glass-panel p-10 text-center space-y-4">
          <p className="font-display text-[19px] font-semibold text-[#F5F5F7]">
            No 2027 resolutions set yet
          </p>
          <p className="text-[13px] text-[#9CA3AF] max-w-md mx-auto">
            Launch the 2027 intro to pick starter listening goals or add a custom resolution below.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {STARTER_RESOLUTIONS.map((starter) => (
              <button
                key={starter.id}
                type="button"
                onClick={() =>
                  onAddResolution({
                    type: starter.type,
                    label: starter.label,
                    targetValue: starter.targetValue,
                  })
                }
                className="px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[12px] font-medium text-[#F5F5F7]"
              >
                + {starter.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {resolutions.map((item) => {
            const { currentValue, completed, pct } = computeResolutionValue(item, stats);
            return (
              <div
                key={item.id}
                className="rounded-2xl glass-panel p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[#F5F5F7]">
                      {item.label}
                    </p>
                    <p className="font-mono text-[11.5px] tabular-nums text-[#9CA3AF] mt-1">
                      {formatResolutionMetric(item, currentValue)} · {pct}%
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.type === 'custom' && (
                      <button
                        type="button"
                        onClick={() => onToggleCustomComplete(item)}
                        aria-label={completed ? 'Mark incomplete' : 'Mark complete'}
                        className={`p-1.5 rounded-full border transition-colors ${
                          completed
                            ? 'bg-[#F5F5F7] text-[#08080A] border-transparent'
                            : 'bg-white/[0.05] text-[#9CA3AF] border-white/[0.12] hover:text-white'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteResolution(item.id)}
                      aria-label={`Delete resolution ${item.label}`}
                      className="p-1.5 rounded-full text-[#6B7280] hover:text-white hover:bg-white/[0.08]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--obsidian-accent)] transition-[width] duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add custom resolution */}
      <form onSubmit={handleAdd} className="flex gap-2.5 max-w-xl">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Add a custom 2027 music resolution..."
          maxLength={100}
          aria-label="New custom resolution"
          className="flex-1 px-4 py-2.5 rounded-xl glass-panel text-[13px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
        />
        <button
          type="submit"
          disabled={adding || !newLabel.trim()}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Add</span>
        </button>
      </form>
    </div>
  );
}
