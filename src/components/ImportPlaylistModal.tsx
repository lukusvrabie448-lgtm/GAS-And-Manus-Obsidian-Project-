import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  Link2,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/music';
import type { Track } from '../types/obsidian';

interface ParsedEntry {
  title: string;
  artist: string;
  duration?: number;
}

interface MatchedItem {
  query: ParsedEntry;
  bestMatch: Track | null;
  confidence: 'exact' | 'close' | 'low' | 'none';
  score: number;
  alternates: Track[];
}

interface ImportPlaylistModalProps {
  open: boolean;
  isSignedIn: boolean;
  jamendoEnabled: boolean;
  onClose: () => void;
  onRequireAuth: () => void;
  onSavePlaylist: (title: string, description: string, tracks: Track[]) => Promise<void>;
}

const SUPPORTED_EXTENSIONS = ['.csv', '.m3u', '.m3u8', '.json', '.txt'];

export function ImportPlaylistModal({
  open,
  isSignedIn,
  jamendoEnabled,
  onClose,
  onRequireAuth,
  onSavePlaylist,
}: ImportPlaylistModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<'input' | 'review' | 'saving'>('input');
  const [sourceTab, setSourceTab] = useState<'url' | 'file'>('url');

  const [playlistUrl, setPlaylistUrl] = useState('');
  const [rawText, setRawText] = useState('');
  const [uploadedFilename, setUploadedFilename] = useState('');

  const [playlistTitle, setPlaylistTitle] = useState('');
  const [playlistDescription, setPlaylistDescription] = useState('');
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);

  const [matches, setMatches] = useState<MatchedItem[]>([]);
  const [selectedTracks, setSelectedTracks] = useState<Record<number, Track | null>>({});
  const [included, setIncluded] = useState<Record<number, boolean>>({});
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  const resetAndClose = () => {
    setStep('input');
    setPlaylistUrl('');
    setRawText('');
    setUploadedFilename('');
    setPlaylistTitle('');
    setPlaylistDescription('');
    setWarning(null);
    setError(null);
    setBusyMessage(null);
    setMatches([]);
    setSelectedTracks({});
    setIncluded({});
    setExpandedRow(null);
    onClose();
  };

  const includedTrackList = useMemo(() => {
    const out: Track[] = [];
    const seen = new Set<string>();
    matches.forEach((_, idx) => {
      if (!included[idx]) return;
      const track = selectedTracks[idx];
      if (!track) return;
      const key = `${track.source}:${track.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(track);
    });
    return out;
  }, [included, matches, selectedTracks]);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setError(null);
    const lowerName = file.name.toLowerCase();
    const valid = SUPPORTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!valid) {
      setError('Unsupported file type. Upload a playlist list (.csv, .m3u, .m3u8, .json, or .txt).');
      return;
    }
    if (file.size > 240_000) {
      setError('File is too large. Keep playlist metadata files under 240 KB.');
      return;
    }
    try {
      const content = await file.text();
      setUploadedFilename(file.name);
      setRawText(content);
    } catch {
      setError('Could not read that file. Try pasting its text instead.');
    }
  };

  const handleParseAndMatch = async () => {
    setError(null);
    setWarning(null);

    if (sourceTab === 'url' && !playlistUrl.trim()) {
      setError('Paste a public playlist link to continue.');
      return;
    }
    if (sourceTab === 'file' && !rawText.trim()) {
      setError('Upload a playlist list file or paste track lines to continue.');
      return;
    }

    setBusyMessage('Reading playlist tracks...');
    try {
      const parseRes = await fetch('/api/import/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          sourceTab === 'url'
            ? { url: playlistUrl.trim() }
            : { content: rawText, filename: uploadedFilename || 'imported_playlist.txt' }
        ),
      });
      const parseData = (await parseRes.json()) as {
        playlistTitle?: string;
        entries?: ParsedEntry[];
        warning?: string;
        error?: string;
      };

      if (!parseRes.ok) {
        setError(parseData.error || 'Could not parse this playlist.');
        setBusyMessage(null);
        return;
      }

      if (parseData.warning) {
        setWarning(parseData.warning);
      }

      const entries = Array.isArray(parseData.entries) ? parseData.entries : [];
      if (entries.length === 0) {
        setBusyMessage(null);
        if (!parseData.warning) {
          setError('No track rows were detected. Try "Artist - Title" lines or a CSV/M3U/JSON export.');
        }
        return;
      }

      const rawTitle = (parseData.playlistTitle || '').trim();
      const friendlyTitle =
        !rawTitle || rawTitle === 'imported_playlist'
          ? 'Imported Playlist'
          : rawTitle.replace(/[_-]+/g, ' ').trim();
      setPlaylistTitle(friendlyTitle);
      setPlaylistDescription(
        sourceTab === 'url'
          ? 'Imported from public playlist link and matched on Obsidian'
          : `Imported from ${uploadedFilename || 'track list'} (${entries.length} parsed)`
      );

      setBusyMessage(
        `Matching ${entries.length} track${entries.length === 1 ? '' : 's'} against Audius${jamendoEnabled ? ', Jamendo' : ''} & YouTube...`
      );

      const matchRes = await fetch('/api/import/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries }),
      });
      const matchData = (await matchRes.json()) as {
        matches?: MatchedItem[];
        error?: string;
      };
      if (!matchRes.ok) {
        setError(matchData.error || 'Failed to match tracks.');
        setBusyMessage(null);
        return;
      }

      const list = Array.isArray(matchData.matches) ? matchData.matches : [];
      const initialSelected: Record<number, Track | null> = {};
      const initialIncluded: Record<number, boolean> = {};
      list.forEach((item, idx) => {
        initialSelected[idx] = item.bestMatch;
        initialIncluded[idx] = Boolean(item.bestMatch && item.confidence !== 'low');
      });

      setMatches(list);
      setSelectedTracks(initialSelected);
      setIncluded(initialIncluded);
      setStep('review');
    } catch {
      setError('Network error while contacting the Obsidian catalog.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleSave = async () => {
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    if (includedTrackList.length === 0) {
      setError('Select at least one matched track to save.');
      return;
    }
    setError(null);
    setStep('saving');
    try {
      await onSavePlaylist(
        playlistTitle.trim() || 'Imported Playlist',
        playlistDescription.trim(),
        includedTrackList
      );
      resetAndClose();
    } catch {
      setError('Could not save playlist to your library. Try again.');
      setStep('review');
    }
  };

  if (!open) return null;

  const matchedCount = matches.filter((m) => Boolean(m.bestMatch)).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-wizard-title"
        className="w-full max-w-[680px] max-h-[88vh] flex flex-col rounded-3xl glass-panel-strong shadow-[0_32px_90px_rgba(0,0,0,0.88)] overflow-hidden animate-obsidian-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] shrink-0">
          <div>
            <h2
              id="import-wizard-title"
              className="font-display text-[20px] font-semibold tracking-tight text-[#F5F5F7]"
            >
              Import Playlist
            </h2>
            <p className="text-[12px] text-[#9CA3AF] mt-0.5">
              Match tracks against Audius{jamendoEnabled ? ', Jamendo' : ''} & YouTube and save to your library
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close import wizard"
            className="p-2 rounded-full text-[#9CA3AF] hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-6 py-3 border-b border-white/[0.06] flex items-center gap-3 text-[12px] shrink-0">
          <span
            className={`flex items-center gap-1.5 font-medium ${
              step === 'input' ? 'text-[#F5F5F7]' : 'text-[#9CA3AF]'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white/[0.1] flex items-center justify-center font-mono text-[10px]">
              1
            </span>
            Source
          </span>
          <span className="h-px flex-1 bg-white/[0.08]" />
          <span
            className={`flex items-center gap-1.5 font-medium ${
              step !== 'input' ? 'text-[#F5F5F7]' : 'text-[#6B7280]'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white/[0.1] flex items-center justify-center font-mono text-[10px]">
              2
            </span>
            Match & Review
          </span>
          <span className="h-px flex-1 bg-white/[0.08]" />
          <span
            className={`flex items-center gap-1.5 font-medium ${
              step === 'saving' ? 'text-[#F5F5F7]' : 'text-[#6B7280]'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white/[0.1] flex items-center justify-center font-mono text-[10px]">
              3
            </span>
            Save
          </span>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto obsidian-scroll px-6 py-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-white/[0.05] border border-white/[0.16] text-[12.5px] text-[#F5F5F7]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D1D5DB]" />
              <span>{error}</span>
            </div>
          )}

          {warning && (
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/[0.12] text-[12.5px] text-[#D1D5DB]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#9CA3AF]" />
              <div>
                <p>{warning}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab('file');
                    setWarning(null);
                  }}
                  className="mt-1.5 text-[12px] font-medium text-[#F5F5F7] underline underline-offset-2"
                >
                  Switch to File / Text import
                </button>
              </div>
            </div>
          )}

          {step === 'input' && (
            <>
              {/* Source Tabs */}
              <div className="inline-flex p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab('url');
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[12.5px] font-medium transition-colors ${
                    sourceTab === 'url'
                      ? 'bg-[var(--obsidian-accent)] text-[#08080A]'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Public Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab('file');
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[12.5px] font-medium transition-colors ${
                    sourceTab === 'file'
                      ? 'bg-[var(--obsidian-accent)] text-[#08080A]'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  File or Text List
                </button>
              </div>

              {sourceTab === 'url' ? (
                <div className="space-y-3">
                  <label className="block">
                    <span className="block text-[12px] font-medium text-[#D1D5DB] mb-1.5">
                      Public playlist URL
                    </span>
                    <input
                      type="url"
                      value={playlistUrl}
                      onChange={(e) => setPlaylistUrl(e.target.value)}
                      placeholder="https://audius.co/artist/playlist/..."
                      className="w-full px-4 py-3 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13.5px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
                    />
                  </label>
                  <p className="text-[11.5px] text-[#9CA3AF] leading-relaxed">
                    Supports public playlists from Audius, Spotify, YouTube Music, Apple Music, SoundCloud, Deezer, and Tidal. If a platform restricts HTML scraping, export your list as CSV, M3U, JSON, or TXT and drop it in the File tab.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.m3u,.m3u8,.json,.txt"
                    onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-6 px-4 rounded-2xl border border-dashed border-white/[0.16] bg-white/[0.02] hover:bg-white/[0.05] transition-colors flex flex-col items-center justify-center gap-2 text-center"
                  >
                    <Upload className="w-5 h-5 text-[#D1D5DB]" />
                    <span className="text-[13px] font-medium text-[#F5F5F7]">
                      {uploadedFilename || 'Upload playlist list (.csv, .m3u, .m3u8, .json, .txt)'}
                    </span>
                    <span className="text-[11.5px] text-[#9CA3AF]">
                      Metadata list only — max 240 KB, up to 40 tracks matched per import
                    </span>
                  </button>

                  <label className="block">
                    <span className="block text-[12px] font-medium text-[#D1D5DB] mb-1.5">
                      Or paste tracks (one per line)
                    </span>
                    <textarea
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      rows={6}
                      placeholder={'Artist - Track Title\nDaft Punk - Voyager\nMidnight Drift by Studio Mono'}
                      className="w-full px-4 py-3 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[12.5px] font-mono text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30 resize-none"
                    />
                  </label>
                </div>
              )}

              {busyMessage && (
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/[0.09] text-[12.5px] text-[#D1D5DB]">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{busyMessage}</span>
                </div>
              )}
            </>
          )}

          {(step === 'review' || step === 'saving') && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-[11.5px] font-medium text-[#9CA3AF] mb-1">
                    Playlist title
                  </span>
                  <input
                    type="text"
                    value={playlistTitle}
                    onChange={(e) => setPlaylistTitle(e.target.value)}
                    maxLength={80}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] focus:outline-none focus:border-white/30"
                  />
                </label>
                <label className="block">
                  <span className="block text-[11.5px] font-medium text-[#9CA3AF] mb-1">
                    Description
                  </span>
                  <input
                    type="text"
                    value={playlistDescription}
                    onChange={(e) => setPlaylistDescription(e.target.value)}
                    maxLength={240}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] focus:outline-none focus:border-white/30"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between text-[12px] text-[#9CA3AF] pt-1">
                <span>
                  Matched <strong className="text-[#F5F5F7] tabular-nums">{matchedCount}</strong> of{' '}
                  <strong className="text-[#F5F5F7] tabular-nums">{matches.length}</strong> entries ·{' '}
                  <strong className="text-[#F5F5F7] tabular-nums">{includedTrackList.length}</strong>{' '}
                  selected to save
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<number, boolean> = {};
                    const selectAll = includedTrackList.length < matchedCount;
                    matches.forEach((_, idx) => {
                      next[idx] = selectAll && Boolean(selectedTracks[idx]);
                    });
                    setIncluded(next);
                  }}
                  className="text-[#D1D5DB] hover:text-white transition-colors"
                >
                  {includedTrackList.length < matchedCount ? 'Select all matched' : 'Clear selection'}
                </button>
              </div>

              <div className="rounded-2xl border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden bg-white/[0.02]">
                {matches.map((item, idx) => {
                  const chosen = selectedTracks[idx];
                  const isIncluded = Boolean(included[idx] && chosen);
                  const isExpanded = expandedRow === idx;

                  return (
                    <div key={`${item.query.title}-${idx}`} className="px-3.5 py-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={!chosen}
                          onClick={() =>
                            setIncluded((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          aria-label={isIncluded ? 'Exclude track' : 'Include track'}
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors disabled:opacity-30 ${
                            isIncluded
                              ? 'bg-[var(--obsidian-accent)] border-transparent text-[#08080A]'
                              : 'border-white/[0.2] bg-transparent text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                        </button>

                        <Artwork
                          src={chosen?.coverUrl}
                          alt={chosen?.title || item.query.title}
                          seed={`${idx}-${item.query.title}`}
                          className="w-10 h-10 shrink-0"
                          rounded="rounded-lg"
                        />

                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-medium text-[#F5F5F7] truncate">
                            {chosen ? chosen.title : item.query.title}
                          </p>
                          <p className="text-[11px] text-[#9CA3AF] truncate">
                            {chosen
                              ? `${chosen.artistName} · ${chosen.source === 'youtube' ? 'YouTube' : chosen.source === 'jamendo' ? 'Jamendo' : 'Audius'} · ${formatTime(chosen.duration)}`
                              : `No match found for "${item.query.artist ? `${item.query.artist} - ` : ''}${item.query.title}"`}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/[0.06] text-[#D1D5DB] border border-white/[0.08]">
                            {item.confidence === 'exact'
                              ? 'Exact'
                              : item.confidence === 'close'
                                ? 'Close'
                                : item.confidence === 'low'
                                  ? 'Low'
                                  : 'Unmatched'}
                          </span>
                          {item.alternates.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setExpandedRow(isExpanded ? null : idx)}
                              className="text-[11px] text-[#9CA3AF] hover:text-white transition-colors"
                            >
                              {isExpanded ? 'Hide' : 'Swap'}
                            </button>
                          )}
                        </div>
                      </div>

                      {isExpanded && item.alternates.length > 0 && (
                        <div className="mt-2.5 ml-8 space-y-1.5 border-l border-white/[0.08] pl-3">
                          {[item.bestMatch, ...item.alternates]
                            .filter((t): t is Track => Boolean(t))
                            .map((alt) => {
                              const active =
                                chosen?.source === alt.source && chosen?.id === alt.id;
                              return (
                                <button
                                  key={`${alt.source}:${alt.id}`}
                                  type="button"
                                  onClick={() => {
                                    setSelectedTracks((prev) => ({ ...prev, [idx]: alt }));
                                    setIncluded((prev) => ({ ...prev, [idx]: true }));
                                    setExpandedRow(null);
                                  }}
                                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                                    active
                                      ? 'bg-white/[0.1] text-[#F5F5F7]'
                                      : 'hover:bg-white/[0.05] text-[#D1D5DB]'
                                  }`}
                                >
                                  <Artwork
                                    src={alt.coverUrl}
                                    alt={alt.title}
                                    seed={alt.id}
                                    className="w-7 h-7 shrink-0"
                                    rounded="rounded-md"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[11.5px] font-medium truncate">
                                      {alt.title}
                                    </p>
                                    <p className="text-[10.5px] text-[#9CA3AF] truncate">
                                      {alt.artistName} · {alt.source}
                                    </p>
                                  </div>
                                  {active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                </button>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/[0.08] bg-[#0B0B0E]/80 shrink-0">
          {step === 'input' ? (
            <>
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2 rounded-full text-[12.5px] font-medium text-[#9CA3AF] hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleParseAndMatch()}
                disabled={Boolean(busyMessage)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold hover:scale-[1.02] active:scale-[0.98] transition-transform disabled:opacity-50"
              >
                {busyMessage ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Matching...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Find Matches</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep('input')}
                disabled={step === 'saving'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-medium text-[#9CA3AF] hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={step === 'saving' || includedTrackList.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold hover:scale-[1.02] active:scale-[0.98] transition-transform disabled:opacity-50"
              >
                {step === 'saving' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>
                      Save {includedTrackList.length} track{includedTrackList.length === 1 ? '' : 's'} to Library
                    </span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
