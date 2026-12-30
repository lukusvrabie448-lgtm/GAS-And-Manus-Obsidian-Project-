import { Check } from 'lucide-react';
import { OBSIDIAN_THEMES } from '../utils/music';
import type { ThemeId } from '../types/obsidian';

interface ThemesPageProps {
  activeTheme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
}

export function ThemesPage({ activeTheme, onSelectTheme }: ThemesPageProps) {
  return (
    <div className="space-y-6 animate-obsidian-in">
      <div>
        <h1 className="font-display text-[28px] font-semibold tracking-tight text-[#F5F5F7]">
          Themes
        </h1>
        <p className="text-[13px] text-[#9CA3AF] mt-1 max-w-xl">
          Obsidian stays anchored in Matte Black Liquid Glass. Choose a subtle accent ring for the beat visualizer and primary controls.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {OBSIDIAN_THEMES.map((theme) => {
          const selected = activeTheme === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => onSelectTheme(theme.id)}
              aria-pressed={selected}
              className={`group rounded-2xl glass-panel p-5 text-left transition-all ${
                selected
                  ? 'border-white/[0.3] bg-white/[0.08]'
                  : 'hover:bg-white/[0.06] border-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <div
                  className="w-12 h-12 rounded-full bg-[#08080A] border-2 flex items-center justify-center"
                  style={{
                    borderColor: theme.ringPreview,
                    boxShadow: `0 0 22px ${theme.ringPreview}40`,
                  }}
                >
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: theme.swatchHex }}
                  />
                </div>
                {selected && (
                  <span className="w-6 h-6 rounded-full bg-[#F5F5F7] text-[#08080A] flex items-center justify-center">
                    <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                  </span>
                )}
              </div>

              <p className="font-display text-[17px] font-semibold text-[#F5F5F7]">
                {theme.name}
              </p>
              <p className="text-[12.5px] text-[#9CA3AF] mt-1 leading-relaxed">
                {theme.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
