import { useEffect, useState } from 'react';
import { Search, UserCheck, UserPlus, X } from 'lucide-react';
import { Artwork } from '../components/Artwork';
import { TrackRow } from '../components/TrackRow';
import { formatCompactCount, getArtistKey, getTrackKey } from '../utils/music';
import type { Artist, Track, TrackSource } from '../types/obsidian';

interface SearchPageProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  likedKeys: Set<string>;
  followedArtistKeys: Set<string>;
  trendingTracks: Track[];
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenArtist: (source: TrackSource, artistId: string) => void;
  onToggleFollowArtist: (artist: {
    source: TrackSource;
    artistId: string;
    artistName: string;
    artistAvatar: string;
  }) => void;
}

const SUGGESTED_TAGS = ['ambient', 'lo-fi', 'electronic', 'synthwave', 'jazz', 'phonk'];

export function SearchPage({
  currentTrack,
  isPlaying,
  likedKeys,
  followedArtistKeys,
  trendingTracks,
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
  onOpenArtist,
  onToggleFollowArtist,
}: SearchPageProps) {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'audius' | 'youtube'>('all');
  const [tab, setTab] = useState<'all' | 'tracks' | 'artists'>('all');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      setTracks([]);
      setArtists([]);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(clean)}&source=${encodeURIComponent(sourceFilter)}`,
          {
            signal: controller.signal,
          }
        );
        if (!res.ok) throw new Error('Search request failed');
        const data = (await res.json()) as { tracks?: Track[]; artists?: Artist[] };
        setTracks(Array.isArray(data.tracks) ? data.tracks : []);
        setArtists(Array.isArray(data.artists) ? data.artists : []);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError('Could not complete search. Please try again.');
        }
      } finally {
        setLoading(false);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, sourceFilter]);

  return (
    <div className="space-y-6 animate-obsidian-in">
      <div>
        <h1 className="font-display text-[28px] font-semibold tracking-tight text-[#F5F5F7]">
          Search
        </h1>
        <p className="text-[13px] text-[#9CA3AF] mt-1">
          Find live tracks and videos across Audius, YouTube, and Jamendo (when configured).
        </p>
      </div>

      {/* Search input */}
      <div className="relative max-w-[620px]">
        <Search className="w-4 h-4 text-[#9CA3AF] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search songs, artists, or moods..."
          aria-label="Search music catalog"
          className="w-full pl-11 pr-10 py-3 rounded-2xl glass-panel text-[14px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#9CA3AF] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick suggestions when empty */}
      {!query.trim() && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setQuery(tag)}
                className="px-4 py-2 rounded-full glass-panel glass-card-hover text-[12.5px] font-medium text-[#D1D5DB] capitalize"
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">
              Trending right now
            </h2>
            <div className="space-y-0.5">
              {trendingTracks.slice(0, 10).map((track, idx) => (
                <TrackRow
                  key={getTrackKey(track.source, track.id)}
                  track={track}
                  index={idx}
                  isCurrent={currentTrack?.source === track.source && currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedKeys.has(getTrackKey(track.source, track.id))}
                  onPlay={() => onPlayTrack(track, trendingTracks)}
                  onToggleLike={() => onToggleLike(track)}
                  onAddToPlaylist={() => onAddToPlaylist(track)}
                  onOpenArtist={() => onOpenArtist(track.source, track.artistId)}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Results tabs */}
      {query.trim() && (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07] w-fit">
              {(['all', 'tracks', 'artists'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTab(item)}
                  className={`px-3.5 py-1.5 rounded-lg text-[12px] font-medium capitalize transition-colors ${
                    tab === item
                      ? 'bg-white/[0.14] text-white'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07] w-fit">
              {([
                { id: 'all', label: 'All Sources' },
                { id: 'audius', label: 'Audius' },
                { id: 'youtube', label: 'YouTube' },
              ] as const).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setSourceFilter(src.id)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap ${
                    sourceFilter === src.id
                      ? 'bg-[var(--obsidian-accent)] text-[#08080A] font-semibold'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-2xl glass-panel p-6 text-[13px] text-[#D1D5DB]">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-[58px] rounded-xl obsidian-skeleton" />
              ))}
            </div>
          ) : (
            <div className="space-y-8">
              {(tab === 'all' || tab === 'artists') && artists.length > 0 && (
                <section className="space-y-3">
                  <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">
                    Artists
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {artists.slice(0, tab === 'artists' ? 12 : 6).map((artist) => {
                      const aKey = getArtistKey(artist.source, artist.id);
                      const isFollowing = followedArtistKeys.has(aKey);
                      return (
                        <div
                          key={aKey}
                          className="flex items-center gap-3 p-3 rounded-2xl glass-panel glass-card-hover"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenArtist(artist.source, artist.id)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            <Artwork
                              src={artist.avatarUrl}
                              alt={artist.name}
                              seed={artist.id}
                              className="w-12 h-12"
                              rounded="rounded-full"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-[13.5px] font-semibold text-[#F5F5F7] truncate">
                                {artist.name}
                              </p>
                              <p className="text-[11.5px] text-[#9CA3AF] truncate">
                                {formatCompactCount(artist.followerCount)} followers
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onToggleFollowArtist({
                                source: artist.source,
                                artistId: artist.id,
                                artistName: artist.name,
                                artistAvatar: artist.avatarUrl,
                              })
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-medium border transition-colors shrink-0 ${
                              isFollowing
                                ? 'bg-white/[0.14] border-white/[0.25] text-white'
                                : 'bg-white/[0.05] border-white/[0.1] text-[#D1D5DB] hover:bg-white/[0.1]'
                            }`}
                          >
                            {isFollowing ? (
                              <>
                                <UserCheck className="w-3 h-3" />
                                <span>Following</span>
                              </>
                            ) : (
                              <>
                                <UserPlus className="w-3 h-3" />
                                <span>Follow</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {(tab === 'all' || tab === 'tracks') && (
                <section className="space-y-2">
                  <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">
                    Tracks
                  </h2>
                  {tracks.length === 0 ? (
                    <div className="rounded-2xl glass-panel p-8 text-center text-[13px] text-[#9CA3AF]">
                      No tracks matched “{query}”. Try another keyword.
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {tracks.map((track, idx) => (
                        <TrackRow
                          key={getTrackKey(track.source, track.id)}
                          track={track}
                          index={idx}
                          isCurrent={
                            currentTrack?.source === track.source &&
                            currentTrack?.id === track.id
                          }
                          isPlaying={isPlaying}
                          isLiked={likedKeys.has(getTrackKey(track.source, track.id))}
                          onPlay={() => onPlayTrack(track, tracks)}
                          onToggleLike={() => onToggleLike(track)}
                          onAddToPlaylist={() => onAddToPlaylist(track)}
                          onOpenArtist={() => onOpenArtist(track.source, track.artistId)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
