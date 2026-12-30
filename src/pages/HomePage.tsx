import { useMemo, useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  Shuffle,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { Artwork } from '../components/Artwork';
import { BeatVisualizerRing } from '../components/BeatVisualizerRing';
import { OBSIDIAN_COVERS } from '../utils/covers';
import { getTimeGreeting, getTrackKey } from '../utils/music';
import type {
  DiscoveryFilter,
  FollowRecord,
  LibraryTrack,
  Playlist,
  Track,
  TrackSource,
} from '../types/obsidian';

interface HomePageProps {
  displayName: string;
  currentTrack: Track | null;
  isPlaying: boolean;
  isCurrentLiked: boolean;
  isCurrentArtistFollowed: boolean;
  trendingTracks: Track[];
  loading: boolean;
  error: string | null;
  discoveryFilter: DiscoveryFilter;
  onChangeDiscoveryFilter: (f: DiscoveryFilter) => void;
  likedTracks: LibraryTrack[];
  recentTracks: LibraryTrack[];
  playlists: Playlist[];
  follows: FollowRecord[];
  likedKeys: Set<string>;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onTogglePlay: () => void;
  onSurpriseMe: () => void;
  onToggleLike: (track: Track) => void;
  onToggleFollow: (track: Track) => void;
  onOpenFxDrawer: () => void;
  onOpenLiked: () => void;
  onOpenPlaylist: (id: string) => void;
  onOpenArtist: (source: TrackSource, artistId: string) => void;
  onRetryLoad: () => void;
}

export function HomePage({
  displayName,
  currentTrack,
  isPlaying,
  isCurrentLiked,
  isCurrentArtistFollowed,
  trendingTracks,
  loading,
  error,
  discoveryFilter,
  onChangeDiscoveryFilter,
  likedTracks,
  recentTracks,
  playlists,
  follows,
  onPlayTrack,
  onTogglePlay,
  onSurpriseMe,
  onToggleLike,
  onToggleFollow,
  onOpenFxDrawer,
  onOpenLiked,
  onOpenPlaylist,
  onOpenArtist,
  onRetryLoad,
}: HomePageProps) {
  const [showAllMadeForYou, setShowAllMadeForYou] = useState(false);

  const greeting = useMemo(
    () => getTimeGreeting(new Date(), displayName),
    [displayName]
  );

  const heroTrack = currentTrack ?? trendingTracks[0] ?? null;

  const filteredDiscovery = useMemo(() => {
    if (discoveryFilter === 'following') {
      const followedIds = new Set(follows.map((f) => `${f.source}:${f.artistId}`));
      return trendingTracks.filter((t) => followedIds.has(`${t.source}:${t.artistId}`));
    }
    if (discoveryFilter === 'music') {
      return [...trendingTracks].sort((a, b) => a.title.localeCompare(b.title));
    }
    return trendingTracks;
  }, [discoveryFilter, follows, trendingTracks]);

  const madeForYou = showAllMadeForYou
    ? filteredDiscovery
    : filteredDiscovery.slice(0, 6);

  // Exactly 2 columns x 4 rows compact Quick-Access grid matching reference screenshot
  const quickAccess = useMemo(() => {
    const items: Array<{
      key: string;
      title: string;
      subtitle: string;
      coverUrl?: string;
      isLikedTile?: boolean;
      round?: boolean;
      onClick: () => void;
    }> = [
      {
        key: 'quick-liked',
        title: 'Liked Songs',
        subtitle: `${likedTracks.length} songs`,
        isLikedTile: true,
        onClick: onOpenLiked,
      },
    ];

    for (const pl of playlists.slice(0, 2)) {
      items.push({
        key: `quick-pl-${pl.id}`,
        title: pl.title,
        subtitle: 'Playlist',
        coverUrl: pl.coverUrl || pl.tracks[0]?.coverUrl || OBSIDIAN_COVERS.monolith,
        onClick: () => onOpenPlaylist(pl.id),
      });
    }

    for (const follow of follows.slice(0, 2)) {
      items.push({
        key: `quick-ar-${follow.key}`,
        title: follow.artistName,
        subtitle: 'Artist',
        coverUrl: follow.artistAvatar || OBSIDIAN_COVERS.chrome,
        round: true,
        onClick: () => onOpenArtist(follow.source, follow.artistId),
      });
    }

    const usedKeys = new Set<string>();
    for (const rec of recentTracks) {
      if (items.length >= 8) break;
      const tKey = getTrackKey(rec.source, rec.trackId);
      if (usedKeys.has(tKey)) continue;
      usedKeys.add(tKey);
      const trackObj: Track = {
        id: rec.trackId,
        source: rec.source,
        title: rec.title,
        artistId: rec.artistId,
        artistName: rec.artistName,
        artistAvatar: rec.artistAvatar ?? '',
        albumName: rec.albumName ?? 'Single',
        coverUrl: rec.coverUrl,
        duration: rec.duration,
        genre: rec.genre,
        bpm: rec.bpm,
        releaseDate: rec.releaseDate ?? '',
      };
      items.push({
        key: `quick-rec-${tKey}`,
        title: rec.title,
        subtitle: rec.artistName,
        coverUrl: rec.coverUrl,
        onClick: () => onPlayTrack(trackObj, trendingTracks),
      });
    }

    for (const tr of trendingTracks) {
      if (items.length >= 8) break;
      const tKey = getTrackKey(tr.source, tr.id);
      if (usedKeys.has(tKey)) continue;
      usedKeys.add(tKey);
      items.push({
        key: `quick-tr-${tKey}`,
        title: tr.title,
        subtitle: tr.artistName,
        coverUrl: tr.coverUrl,
        onClick: () => onPlayTrack(tr, trendingTracks),
      });
    }

    return items.slice(0, 8);
  }, [
    likedTracks.length,
    playlists,
    follows,
    recentTracks,
    trendingTracks,
    onOpenLiked,
    onOpenPlaylist,
    onOpenArtist,
    onPlayTrack,
  ]);

  return (
    <div className="space-y-5 animate-obsidian-in">
      {/* Hero Banner matching reference screenshot hierarchy — strictly monochrome */}
      <section
        aria-label="Now playing highlight"
        className="relative overflow-hidden rounded-3xl glass-panel px-6 py-6 sm:px-9 sm:py-7"
      >
        {/* Subtle monochrome blurred artwork backdrop */}
        {heroTrack?.coverUrl && (
          <img
            src={heroTrack.coverUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover grayscale opacity-[0.18] blur-3xl scale-125 pointer-events-none select-none"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#08080A]/90 via-[#08080A]/65 to-[#08080A]/45 pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex-1 min-w-0 w-full space-y-5 text-center md:text-left">
            <div className="space-y-2.5">
              {/* Dominant Greeting H1 per reference layout */}
              <h1 className="font-display text-[32px] sm:text-[42px] lg:text-[46px] font-semibold tracking-tight text-[#F5F5F7] leading-[1.06] [text-wrap:balance]">
                {greeting}
              </h1>

              {/* Active track title & muted artist beneath greeting */}
              <div className="space-y-0.5 pt-0.5">
                <p className="text-[18px] sm:text-[20px] font-semibold text-[#F5F5F7] truncate">
                  {heroTrack ? heroTrack.title : 'Matte Black Sound'}
                </p>
                <p className="text-[13.5px] text-[#9CA3AF] truncate">
                  {heroTrack ? (
                    <button
                      type="button"
                      onClick={() => onOpenArtist(heroTrack.source, heroTrack.artistId)}
                      className="hover:text-white transition-colors"
                    >
                      {heroTrack.artistName}
                    </button>
                  ) : (
                    'Streaming live from Audius'
                  )}
                </p>
              </div>
            </div>

            {/* Action Pills Row */}
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (currentTrack) {
                    onTogglePlay();
                  } else if (heroTrack) {
                    onPlayTrack(heroTrack, trendingTracks);
                  }
                }}
                disabled={!heroTrack}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13.5px] font-semibold hover:scale-[1.02] active:scale-[0.98] transition-transform shadow-[0_0_24px_var(--obsidian-glow)] disabled:opacity-50"
              >
                {isPlaying && currentTrack?.id === heroTrack?.id ? (
                  <>
                    <Pause className="w-4 h-4" fill="currentColor" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" fill="currentColor" />
                    <span>Play</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onSurpriseMe}
                disabled={trendingTracks.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] text-[13px] font-medium text-[#F5F5F7] transition-colors disabled:opacity-50"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Surprise me</span>
              </button>

              {heroTrack && (
                <>
                  <button
                    type="button"
                    onClick={() => onToggleLike(heroTrack)}
                    aria-label={isCurrentLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                    className={`p-2.5 rounded-full transition-colors ${
                      isCurrentLiked
                        ? 'text-[#F5F5F7] bg-white/[0.12]'
                        : 'text-[#D1D5DB] hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    <Heart className="w-4 h-4" fill={isCurrentLiked ? 'currentColor' : 'none'} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFollow(heroTrack)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                      isCurrentArtistFollowed
                        ? 'bg-white/[0.14] border-white/[0.24] text-white'
                        : 'bg-white/[0.06] border-white/[0.1] text-[#D1D5DB] hover:bg-white/[0.11]'
                    }`}
                  >
                    {isCurrentArtistFollowed ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Follow</span>
                      </>
                    )}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onOpenFxDrawer}
                title="Open Audio FX"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[12.5px] font-medium text-[#D1D5DB] transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Audio FX</span>
              </button>
            </div>
          </div>

          <BeatVisualizerRing
            coverUrl={heroTrack?.coverUrl || OBSIDIAN_COVERS.heroVinyl}
            title={heroTrack?.title || 'Obsidian'}
            seed={heroTrack?.id || 'obsidian-hero'}
            isPlaying={isPlaying}
            size={208}
          />
        </div>
      </section>

      {/* Discovery Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto obsidian-scroll pb-0.5">
        {(['all', 'music', 'trending', 'following'] as DiscoveryFilter[]).map((pill) => {
          const active = discoveryFilter === pill;
          const label = pill.charAt(0).toUpperCase() + pill.slice(1);
          return (
            <button
              key={pill}
              type="button"
              onClick={() => onChangeDiscoveryFilter(pill)}
              aria-pressed={active}
              className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-[var(--obsidian-accent)] text-[#08080A] border-transparent font-semibold'
                  : 'bg-white/[0.05] text-[#D1D5DB] border-white/[0.08] hover:bg-white/[0.1]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Quick-Access EXACTLY 2 columns x 4 rows Grid */}
      <section aria-label="Quick access">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {loading && quickAccess.length <= 1
            ? Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-[68px] rounded-xl obsidian-skeleton" />
              ))
            : quickAccess.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className="group flex items-center gap-3.5 p-2 pr-4 rounded-xl glass-panel glass-card-hover text-left overflow-hidden h-[68px]"
                >
                  {item.isLikedTile ? (
                    <span className="w-[52px] h-[52px] rounded-lg bg-gradient-to-br from-white/[0.22] to-white/[0.06] border border-white/[0.14] flex items-center justify-center shrink-0">
                      <Heart className="w-5 h-5 text-[#F5F5F7]" fill="currentColor" />
                    </span>
                  ) : (
                    <Artwork
                      src={item.coverUrl}
                      alt={item.title}
                      seed={item.key}
                      className="w-[52px] h-[52px] shrink-0"
                      rounded={item.round ? 'rounded-full' : 'rounded-lg'}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-[#F5F5F7] truncate">
                      {item.title}
                    </p>
                    <p className="text-[12px] text-[#9CA3AF] truncate">{item.subtitle}</p>
                  </div>
                </button>
              ))}
        </div>
      </section>

      {/* Made for you Horizontal Shelf */}
      <section aria-label="Made for you">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="font-display text-[20px] font-semibold tracking-tight text-[#F5F5F7]">
            Made for you
          </h2>
          {filteredDiscovery.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAllMadeForYou((v) => !v)}
              className="text-[12.5px] font-medium text-[#9CA3AF] hover:text-white transition-colors whitespace-nowrap"
            >
              {showAllMadeForYou ? 'Show less' : 'Show all'}
            </button>
          )}
        </div>

        {error && trendingTracks.length === 0 ? (
          <div className="rounded-2xl glass-panel p-8 text-center space-y-3">
            <p className="text-[14px] font-medium text-[#F5F5F7]">
              Unable to reach music catalog
            </p>
            <p className="text-[12.5px] text-[#9CA3AF]">{error}</p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="px-5 py-2 rounded-full bg-[#F5F5F7] text-[#08080A] text-[12.5px] font-semibold"
            >
              Retry
            </button>
          </div>
        ) : loading && trendingTracks.length === 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2.5">
                <div className="aspect-square rounded-2xl obsidian-skeleton" />
                <div className="h-3.5 w-3/4 rounded obsidian-skeleton" />
                <div className="h-3 w-1/2 rounded obsidian-skeleton" />
              </div>
            ))}
          </div>
        ) : madeForYou.length === 0 ? (
          <div className="rounded-2xl glass-panel p-8 text-center">
            <p className="text-[13.5px] text-[#D1D5DB]">
              {discoveryFilter === 'following'
                ? 'Follow artists from Search or the hero banner to see their tracks here.'
                : 'No tracks available for this filter right now.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {madeForYou.map((track) => {
              const isCurrent =
                currentTrack?.source === track.source && currentTrack?.id === track.id;
              return (
                <div
                  key={getTrackKey(track.source, track.id)}
                  className="group rounded-2xl glass-panel glass-card-hover p-2.5 flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, filteredDiscovery)}
                    className="relative aspect-square w-full mb-2.5 rounded-xl overflow-hidden text-left"
                  >
                    <Artwork
                      src={track.coverUrl}
                      alt={track.title}
                      seed={track.id}
                      className="w-full h-full"
                      rounded="rounded-xl"
                    />
                    <span
                      className={`absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] flex items-center justify-center shadow-[0_8px_20px_rgba(0,0,0,0.6)] transition-all duration-150 ${
                        isCurrent && isPlaying
                          ? 'opacity-100 translate-y-0'
                          : 'opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0'
                      }`}
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="w-4 h-4" fill="currentColor" />
                      ) : (
                        <Play className="w-4 h-4 ml-0.5" fill="currentColor" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, filteredDiscovery)}
                    className="text-left"
                  >
                    <p className="text-[13px] font-semibold text-[#F5F5F7] truncate">
                      {track.title}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenArtist(track.source, track.artistId)}
                    className="text-left mt-0.5"
                  >
                    <p className="text-[11.5px] text-[#9CA3AF] hover:text-white truncate transition-colors">
                      {track.artistName}
                    </p>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
