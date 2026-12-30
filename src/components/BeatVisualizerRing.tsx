import { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/engine';
import { Artwork } from './Artwork';

interface BeatVisualizerRingProps {
  coverUrl?: string;
  title: string;
  seed: string;
  isPlaying: boolean;
  size?: number;
}

function drawSmoothClosedCurve(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>
) {
  const n = points.length;
  if (n < 3) return;
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    const p0 = points[i];
    const p1 = points[(i + 1) % n];
    const mx = (p0.x + p1.x) / 2;
    const my = (p0.y + p1.y) / 2;
    if (i === 0) {
      const prev = points[n - 1];
      ctx.moveTo((prev.x + p0.x) / 2, (prev.y + p0.y) / 2);
    }
    ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
  }
  ctx.closePath();
}

export function BeatVisualizerRing({
  coverUrl,
  title,
  seed,
  isPlaying,
  size = 216,
}: BeatVisualizerRingProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bins = new Uint8Array(128);
    let rafId = 0;
    let idleTimer = 0;
    let phase = 0;
    let disposed = false;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const scheduleNext = () => {
      if (disposed || reducedMotion) return;
      if (isPlayingRef.current) {
        rafId = requestAnimationFrame(draw);
      } else {
        idleTimer = window.setTimeout(() => {
          rafId = requestAnimationFrame(draw);
        }, 120);
      }
    };

    const draw = () => {
      if (disposed) return;
      phase += isPlayingRef.current ? 0.036 : 0.05;
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const artRadius = size * 0.31;

      const rootStyle = getComputedStyle(document.documentElement);
      const ringRgb = rootStyle.getPropertyValue('--obsidian-ring-rgb').trim() || '255, 255, 255';

      const hasData = isPlayingRef.current && audioEngine.getFrequencyData(bins);
      let bassEnergy = 0;
      if (hasData) {
        let sum = 0;
        for (let i = 0; i < 14; i += 1) sum += bins[i];
        bassEnergy = sum / (14 * 255);
      } else if (isPlayingRef.current) {
        bassEnergy = 0.24 + 0.12 * Math.sin(phase * 1.9);
      } else {
        bassEnergy = 0.06 + 0.03 * Math.sin(phase);
      }

      // Soft ambient monochrome halo
      const haloR = artRadius + 30 + bassEnergy * 18;
      const halo = ctx.createRadialGradient(cx, cy, artRadius - 4, cx, cy, haloR);
      halo.addColorStop(0, `rgba(${ringRgb}, ${0.14 + bassEnergy * 0.18})`);
      halo.addColorStop(0.58, `rgba(${ringRgb}, ${0.05 + bassEnergy * 0.08})`);
      halo.addColorStop(1, `rgba(${ringRgb}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Organic layered liquid-wave blob rings (strict monochrome silver/white)
      const layers = [
        {
          radiusOffset: 16,
          amp: isPlayingRef.current ? 16 : 6,
          freqA: 3,
          freqB: 5,
          speed: 1.0,
          fillAlpha: 0.1 + bassEnergy * 0.1,
          strokeAlpha: 0.22 + bassEnergy * 0.18,
          lineWidth: 1.25,
        },
        {
          radiusOffset: 10,
          amp: isPlayingRef.current ? 12 : 4.5,
          freqA: 4,
          freqB: 7,
          speed: -1.35,
          fillAlpha: 0.16 + bassEnergy * 0.14,
          strokeAlpha: 0.42 + bassEnergy * 0.26,
          lineWidth: 1.5,
        },
        {
          radiusOffset: 6,
          amp: isPlayingRef.current ? 8 : 3,
          freqA: 2,
          freqB: 6,
          speed: 1.7,
          fillAlpha: 0.22 + bassEnergy * 0.18,
          strokeAlpha: 0.72 + bassEnergy * 0.22,
          lineWidth: 1.6,
        },
      ];

      const segments = 48;
      const step = (Math.PI * 2) / segments;

      for (const layer of layers) {
        const pts: Array<{ x: number; y: number }> = [];
        for (let i = 0; i < segments; i += 1) {
          const angle = i * step;
          let mag = 0.25;
          if (hasData) {
            const mirrored = i < segments / 2 ? i : segments - 1 - i;
            const binIdx = Math.min(bins.length - 1, Math.floor((mirrored / (segments / 2)) * 42));
            mag = Math.max(0.14, bins[binIdx] / 255);
          } else if (isPlayingRef.current && !reducedMotion) {
            mag = 0.35 + 0.35 * Math.sin(phase * 1.4 + angle * 2);
          } else {
            mag = 0.25 + 0.14 * Math.sin(phase + angle * 2);
          }

          const harmonic =
            Math.sin(angle * layer.freqA + phase * layer.speed) * 0.6 +
            Math.cos(angle * layer.freqB - phase * layer.speed * 0.8) * 0.4;
          const r =
            artRadius +
            layer.radiusOffset +
            bassEnergy * 8 +
            harmonic * layer.amp * (0.45 + mag * 0.85);
          pts.push({
            x: cx + Math.cos(angle) * r,
            y: cy + Math.sin(angle) * r,
          });
        }

        drawSmoothClosedCurve(ctx, pts);
        ctx.fillStyle = `rgba(${ringRgb}, ${layer.fillAlpha})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${ringRgb}, ${layer.strokeAlpha})`;
        ctx.lineWidth = layer.lineWidth;
        ctx.stroke();
      }

      scheduleNext();
    };

    draw();
    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (idleTimer) window.clearTimeout(idleTimer);
    };
  }, [size, isPlaying]);

  const artSize = Math.round(size * 0.6);

  return (
    <div
      className="relative flex items-center justify-center shrink-0 select-none"
      style={{ width: size, height: size }}
      data-testid="beat-visualizer-ring"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ width: size, height: size }}
      />
      <div
        className="relative rounded-full overflow-hidden border border-white/25 shadow-[0_12px_40px_rgba(0,0,0,0.75)] transition-transform duration-300"
        style={{
          width: artSize,
          height: artSize,
          transform: isPlaying ? 'scale(1.02)' : 'scale(0.98)',
        }}
      >
        <Artwork
          src={coverUrl}
          alt={title}
          seed={seed}
          rounded="rounded-full"
          className="w-full h-full"
        />
      </div>
    </div>
  );
}
