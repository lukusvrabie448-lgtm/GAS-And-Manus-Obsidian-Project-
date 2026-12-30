import { useEffect, useRef, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { STARTER_RESOLUTIONS } from '../utils/music';
import type { ResolutionType } from '../types/obsidian';

export interface SelectedResolutionDraft {
  id?: string;
  type: ResolutionType;
  label: string;
  targetValue: number;
}

interface NewYearIntroModalProps {
  open: boolean;
  onSave: (drafts: SelectedResolutionDraft[]) => Promise<void> | void;
  onSkip: () => Promise<void> | void;
}

export function NewYearIntroModal({ open, onSave, onSkip }: NewYearIntroModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(['res-hours-50', 'res-follow-10']);
  const [customText, setCustomText] = useState('');
  const [customList, setCustomList] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 68 }).map(() => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.8 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.28,
      vy: -0.15 - Math.random() * 0.35,
      alpha: 0.12 + Math.random() * 0.35,
    }));

    let rafId = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) {
          p.y = canvas.height + 10;
          p.x = Math.random() * canvas.width;
        }
        if (p.x < -10) p.x = canvas.width + 10;
        if (p.x > canvas.width + 10) p.x = -10;

        ctx.fillStyle = `rgba(245, 245, 247, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reduced) {
        rafId = requestAnimationFrame(render);
      }
    };
    render();

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [open]);

  if (!open) return null;

  const toggleStarter = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const addCustomGoal = () => {
    const clean = customText.trim().slice(0, 100);
    if (!clean) return;
    if (!customList.includes(clean)) {
      setCustomList((prev) => [...prev, clean]);
    }
    setCustomText('');
  };

  const handleConfirm = async () => {
    setSaving(true);
    try {
      const drafts: SelectedResolutionDraft[] = [];
      for (const id of selectedIds) {
        const starter = STARTER_RESOLUTIONS.find((r) => r.id === id);
        if (starter) {
          drafts.push({
            id: starter.id,
            type: starter.type,
            label: starter.label,
            targetValue: starter.targetValue,
          });
        }
      }
      for (const label of customList) {
        drafts.push({
          type: 'custom',
          label,
          targetValue: 1,
        });
      }
      await onSave(drafts);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to 2027 — Set Your Sound"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#060608]/95 backdrop-blur-2xl overflow-y-auto p-4 sm:p-8"
    >
      <canvas
        ref={canvasRef}
        className="fixed inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      />

      {/* Concentric visualizer rings */}
      <div className="fixed inset-0 flex items-center justify-center pointer-events-none overflow-hidden" aria-hidden="true">
        <div className="w-[420px] h-[420px] rounded-full border border-white/[0.08] animate-obsidian-pulse-ring" />
        <div
          className="absolute w-[640px] h-[640px] rounded-full border border-white/[0.05] animate-obsidian-pulse-ring"
          style={{ animationDelay: '1.2s' }}
        />
        <div
          className="absolute w-[840px] h-[840px] rounded-full border border-white/[0.03] animate-obsidian-pulse-ring"
          style={{ animationDelay: '2.4s' }}
        />
      </div>

      <div className="relative z-10 w-full max-w-[680px] rounded-3xl glass-panel-strong p-6 sm:p-10 shadow-[0_32px_90px_rgba(0,0,0,0.85)] animate-obsidian-in my-auto">
        <button
          type="button"
          onClick={onSkip}
          aria-label="Skip 2027 intro"
          className="absolute top-5 right-5 p-2 rounded-full text-[#9CA3AF] hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center mb-8">
          <p className="font-mono text-[11px] tracking-[0.22em] text-[#9CA3AF] uppercase mb-3">
            Obsidian · Edition 2027
          </p>
          <h1 className="font-display text-[32px] sm:text-[42px] font-semibold tracking-tight text-[#F5F5F7] leading-[1.08] [text-wrap:balance]">
            Welcome to 2027 — Set Your Sound
          </h1>
          <p className="text-[14px] text-[#9CA3AF] mt-3 max-w-[460px] mx-auto leading-relaxed">
            Pick your listening goals for the year ahead. Progress tracks automatically as you play music, follow artists, and build playlists.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          {STARTER_RESOLUTIONS.map((item) => {
            const selected = selectedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleStarter(item.id)}
                aria-pressed={selected}
                className={`flex items-center justify-between gap-3 p-4 rounded-2xl text-left border transition-all ${
                  selected
                    ? 'bg-white/[0.11] border-white/[0.3] text-[#F5F5F7] shadow-[0_0_24px_rgba(255,255,255,0.08)]'
                    : 'bg-white/[0.03] border-white/[0.07] text-[#D1D5DB] hover:bg-white/[0.06]'
                }`}
              >
                <div>
                  <p className="text-[13.5px] font-semibold">{item.label}</p>
                  <p className="font-mono text-[11px] text-[#9CA3AF] mt-1 tabular-nums">
                    Target · {item.type === 'minutes' ? '50 hrs' : `${item.targetValue} ${item.unit}`}
                  </p>
                </div>
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                    selected
                      ? 'bg-[#F5F5F7] text-[#08080A] border-transparent'
                      : 'border-white/20 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
              </button>
            );
          })}
        </div>

        {/* Custom goal input */}
        <div className="space-y-2.5 mb-7">
          <div className="flex gap-2">
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomGoal();
                }
              }}
              placeholder="Add a custom 2027 music goal..."
              maxLength={100}
              aria-label="Custom 2027 music goal"
              className="flex-1 px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
            />
            <button
              type="button"
              onClick={addCustomGoal}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] text-[13px] font-medium text-[#F5F5F7] transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
          {customList.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {customList.map((goal) => (
                <span
                  key={goal}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.08] border border-white/[0.12] text-[12px] text-[#F5F5F7]"
                >
                  {goal}
                  <button
                    type="button"
                    onClick={() => setCustomList((prev) => prev.filter((g) => g !== goal))}
                    aria-label={`Remove ${goal}`}
                    className="text-[#9CA3AF] hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={handleConfirm}
            className="w-full sm:w-auto px-8 py-3 rounded-full bg-[#F5F5F7] text-[#08080A] text-[13.5px] font-semibold hover:bg-white transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? 'Saving resolutions...' : 'Save 2027 Resolutions'}
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.09] text-[13px] font-medium text-[#D1D5DB] transition-colors"
          >
            Enter Obsidian
          </button>
        </div>
      </div>
    </div>
  );
}
