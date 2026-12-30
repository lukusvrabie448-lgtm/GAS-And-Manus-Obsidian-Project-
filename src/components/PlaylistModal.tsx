import { useState } from 'react';
import { X } from 'lucide-react';
import { Artwork } from './Artwork';
import type { Playlist, Track } from '../types/obsidian';

interface CreatePlaylistModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (title: string, description: string) => Promise<void> | void;
}

export function CreatePlaylistModal({ open, onClose, onCreate }: CreatePlaylistModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    setSaving(true);
    try {
      await onCreate(cleanTitle, description.trim());
      setTitle('');
      setDescription('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create playlist"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="relative w-full max-w-[400px] rounded-3xl glass-panel-strong p-6 shadow-[0_28px_70px_rgba(0,0,0,0.85)] animate-obsidian-in">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-2 rounded-full text-[#9CA3AF] hover:text-white hover:bg-white/[0.08]"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 className="font-display text-[20px] font-semibold text-[#F5F5F7] mb-1">
          New Playlist
        </h2>
        <p className="text-[12.5px] text-[#9CA3AF] mb-5">
          Curate your matte obsidian listening collection.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Playlist title"
            aria-label="Playlist title"
            maxLength={80}
            required
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description"
            aria-label="Playlist description"
            maxLength={240}
            rows={3}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30 resize-none"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-[12.5px] font-medium text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="px-5 py-2 rounded-xl bg-[#F5F5F7] text-[#08080A] text-[12.5px] font-semibold hover:bg-white disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AddToPlaylistModalProps {
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onAdd: (playlist: Playlist, track: Track) => Promise<void> | void;
  onCreateNew: () => void;
}

export function AddToPlaylistModal({
  track,
  playlists,
  onClose,
  onAdd,
  onCreateNew,
}: AddToPlaylistModalProps) {
  if (!track) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add to playlist"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="relative w-full max-w-[380px] rounded-3xl glass-panel-strong p-6 shadow-[0_28px_70px_rgba(0,0,0,0.85)] animate-obsidian-in">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-2 rounded-full text-[#9CA3AF] hover:text-white hover:bg-white/[0.08]"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 className="font-display text-[18px] font-semibold text-[#F5F5F7]">
          Add to Playlist
        </h2>
        <p className="text-[12px] text-[#9CA3AF] truncate mt-0.5 mb-4">
          {track.title} · {track.artistName}
        </p>

        <div className="max-h-[260px] overflow-y-auto obsidian-scroll space-y-1.5 mb-4">
          {playlists.length === 0 ? (
            <p className="text-[12.5px] text-[#9CA3AF] py-6 text-center">
              No playlists yet. Create one below.
            </p>
          ) : (
            playlists.map((pl) => {
              const alreadyIn = pl.tracks.some(
                (t) => t.source === track.source && t.id === track.id
              );
              return (
                <button
                  key={pl.id}
                  type="button"
                  disabled={alreadyIn}
                  onClick={async () => {
                    await onAdd(pl, track);
                    onClose();
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] text-left transition-colors disabled:opacity-50"
                >
                  <Artwork
                    src={pl.coverUrl || pl.tracks[0]?.coverUrl}
                    alt={pl.title}
                    seed={pl.id}
                    className="w-10 h-10"
                    rounded="rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-[#F5F5F7] truncate">{pl.title}</p>
                    <p className="text-[11px] text-[#9CA3AF]">
                      {alreadyIn ? 'Already added' : `${pl.tracks.length} tracks`}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onCreateNew();
          }}
          className="w-full py-2.5 rounded-xl bg-[#F5F5F7] text-[#08080A] text-[12.5px] font-semibold hover:bg-white transition-colors"
        >
          Create New Playlist
        </button>
      </div>
    </div>
  );
}
