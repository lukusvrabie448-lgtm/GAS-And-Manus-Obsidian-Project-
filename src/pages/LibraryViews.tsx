import { Play, Trash2, UserCheck, UserPlus } from 'lucide-react';
import { Artwork } from '../components/Artwork';
import { TrackRow } from '../components/TrackRow';
import { OBSIDIAN_COVERS } from '../utils/covers';
import { formatCompactCount, getTrackKey } from '../utils/music';
import type {
  Artist,
  LibraryTrack,
  Playlist,
  Track,
  TrackSource,
} from '../types/obsidian';

function libToTrack(rec: LibraryTrack): Track {
  return {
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
}

interface LikedOrRecentsProps {
  mode: 'liked' | 'recents';
  items: LibraryTrack[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedKeys: Set<string>;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenArtist: (source: TrackSource, artistId: string) => void;
}

export function TrackCollectionPage({
  mode,
  items,
  currentTrack,
  isPlaying,
  likedKeys,
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
  onOpenArtist,
}: LikedOrRecentsProps) {
  const tracks = items.map(libToTrack);
  const title = mode === 'liked' ? 'Liked Songs' : 'Recents';
  const subtitle =
    mode === 'liked'
      ? `${tracks.length} saved tracks synced across devices`
      : `Your last ${tracks.length} played tracks`;

  return (
    <div className="space-y-6 animate-obsidian-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 rounded-3xl glass-panel p-6 sm:p-8">
        <div className="flex items-center gap-5">
          <Artwork
            src={tracks[0]?.coverUrl || (mode === 'liked' ? OBSIDIAN_COVERS.heroVinyl : OBSIDIAN_COVERS.midnight)}
            alt={title}
            seed={title}
            className="w-20 h-20 sm:w-24 sm:h-24"
            rounded="rounded-2xl"
          />
          <div>
            <p className="text-[12px] text-[#9CA3AF]">Collection</p>
            <h1 className="font-display text-[30px] sm:text-[36px] font-semibold tracking-tight text-[#F5F5F7]">
              {title}
            </h1>
            <p className="text-[13px] text-[#9CA3AF] mt-1">{subtitle}</p>
          </div>
        </div>
        {tracks.length > 0 && (
          <button
            type="button"
            onClick={() => onPlayTrack(tracks[0], tracks)}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold w-fit"
          >
            <Play className="w-4 h-4" fill="currentColor" />
            <span>Play all</span>
          </button>
        )}
      </div>

      {tracks.length === 0 ? (
        <div className="rounded-2xl glass-panel p-12 text-center">
          <p className="text-[14px] font-medium text-[#F5F5F7]">
            {mode === 'liked' ? 'No liked songs yet' : 'No listening history yet'}
          </p>
          <p className="text-[12.5px] text-[#9CA3AF] mt-1">
            {mode === 'liked'
              ? 'Tap the heart on any track to save it here.'
              : 'Play any track from Home or Search to populate Recents.'}
          </p>
        </div>
      ) : (
        <div className="space-y-0.5">
          {tracks.map((track, idx) => (
            <TrackRow
              key={`${mode}-${getTrackKey(track.source, track.id)}`}
              track={track}
              index={idx}
              isCurrent={currentTrack?.source === track.source && currentTrack?.id === track.id}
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
    </div>
  );
}

interface PlaylistPageProps {
  playlist: Playlist;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedKeys: Set<string>;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onRemoveFromPlaylist: (source: TrackSource, trackId: string) => void;
  onDeletePlaylist: () => void;
  onOpenArtist: (source: TrackSource, artistId: string) => void;
}

export function PlaylistPage({
  playlist,
  currentTrack,
  isPlaying,
  likedKeys,
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  onDeletePlaylist,
  onOpenArtist,
}: PlaylistPageProps) {
  return (
    <div className="space-y-6 animate-obsidian-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 rounded-3xl glass-panel p-6 sm:p-8">
        <div className="flex items-center gap-5">
          <Artwork
            src={playlist.coverUrl || playlist.tracks[0]?.coverUrl || OBSIDIAN_COVERS.monolith}
            alt={playlist.title}
            seed={playlist.id}
            className="w-24 h-24 sm:w-28 sm:h-28"
            rounded="rounded-2xl"
          />
          <div className="min-w-0">
            <p className="text-[12px] text-[#9CA3AF]">Playlist</p>
            <h1 className="font-display text-[30px] sm:text-[38px] font-semibold tracking-tight text-[#F5F5F7] truncate">
              {playlist.title}
            </h1>
            {playlist.description && (
              <p className="text-[13px] text-[#9CA3AF] mt-1 max-w-xl">
                {playlist.description}
              </p>
            )}
            <p className="font-mono text-[11.5px] text-[#6B7280] mt-2 tabular-nums">
              {playlist.tracks.length} tracks
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {playlist.tracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayTrack(playlist.tracks[0], playlist.tracks)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold"
            >
              <Play className="w-4 h-4" fill="currentColor" />
              <span>Play</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDeletePlaylist}
            aria-label={`Delete playlist ${playlist.title}`}
            className="p-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[#9CA3AF] hover:text-white transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {playlist.tracks.length === 0 ? (
        <div className="rounded-2xl glass-panel p-12 text-center">
          <p className="text-[14px] font-medium text-[#F5F5F7]">This playlist is empty</p>
          <p className="text-[12.5px] text-[#9CA3AF] mt-1">
            Click the + icon on any track row to add songs here.
          </p>
        </div>
      ) : (
        <div className="space-y-0.5">
          {playlist.tracks.map((track, idx) => (
            <TrackRow
              key={`${playlist.id}-${getTrackKey(track.source, track.id)}`}
              track={track}
              index={idx}
              isCurrent={currentTrack?.source === track.source && currentTrack?.id === track.id}
              isPlaying={isPlaying}
              isLiked={likedKeys.has(getTrackKey(track.source, track.id))}
              onPlay={() => onPlayTrack(track, playlist.tracks)}
              onToggleLike={() => onToggleLike(track)}
              onAddToPlaylist={() => onAddToPlaylist(track)}
              onRemove={() => onRemoveFromPlaylist(track.source, track.id)}
              onOpenArtist={() => onOpenArtist(track.source, track.artistId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface ArtistPageProps {
  artist: Artist | null;
  tracks: Track[];
  loading: boolean;
  isFollowing: boolean;
  currentTrack: Track | null;
  isPlaying: boolean;
  likedKeys: Set<string>;
  onToggleFollow: () => void;
  onPlayTrack: (track: Track, list?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenArtist: (source: TrackSource, artistId: string) => void;
}

export function ArtistPage({
  artist,
  tracks,
  loading,
  isFollowing,
  currentTrack,
  isPlaying,
  likedKeys,
  onToggleFollow,
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
  onOpenArtist,
}: ArtistPageProps) {
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-[180px] rounded-3xl obsidian-skeleton" />
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[56px] rounded-xl obsidian-skeleton" />
          ))}
        </div>
      </div>
    );
  }

  if (!artist) {
    return (
      <div className="rounded-2xl glass-panel p-12 text-center">
        <p className="text-[14px] text-[#D1D5DB]">Artist profile unavailable.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-obsidian-in">
      <div className="relative overflow-hidden rounded-3xl glass-panel p-6 sm:p-9">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="flex items-center gap-5 min-w-0">
            <Artwork
              src={artist.avatarUrl}
              alt={artist.name}
              seed={artist.id}
              className="w-24 h-24 sm:w-28 sm:h-28 border border-white/15"
              rounded="rounded-full"
            />
            <div className="min-w-0">
              <p className="text-[12px] text-[#9CA3AF]">
                Artist · {artist.source === 'audius' ? 'Audius' : 'Jamendo'}
              </p>
              <h1 className="font-display text-[30px] sm:text-[40px] font-semibold tracking-tight text-[#F5F5F7] truncate">
                {artist.name}
              </h1>
              <p className="text-[12.5px] text-[#9CA3AF] mt-1">
                {formatCompactCount(artist.followerCount)} followers · {artist.trackCount} tracks
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {tracks.length > 0 && (
              <button
                type="button"
                onClick={() => onPlayTrack(tracks[0], tracks)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold"
              >
                <Play className="w-4 h-4" fill="currentColor" />
                <span>Play</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleFollow}
              className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border text-[13px] font-medium transition-colors ${
                isFollowing
                  ? 'bg-white/[0.16] border-white/[0.3] text-white'
                  : 'bg-white/[0.05] border-white/[0.12] text-[#F5F5F7] hover:bg-white/[0.1]'
              }`}
            >
              {isFollowing ? (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>Following</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Follow</span>
                </>
              )}
            </button>
          </div>
        </div>

        {artist.bio && (
          <p className="text-[13px] text-[#9CA3AF] mt-5 max-w-2xl leading-relaxed">
            {artist.bio}
          </p>
        )}
      </div>

      <section className="space-y-2">
        <h2 className="font-display text-[18px] font-semibold text-[#F5F5F7]">
          Latest Releases
        </h2>
        {tracks.length === 0 ? (
          <div className="rounded-2xl glass-panel p-8 text-center text-[13px] text-[#9CA3AF]">
            No tracks listed for this artist yet.
          </div>
        ) : (
          <div className="space-y-0.5">
            {tracks.map((track, idx) => (
              <TrackRow
                key={getTrackKey(track.source, track.id)}
                track={track}
                index={idx}
                isCurrent={currentTrack?.source === track.source && currentTrack?.id === track.id}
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
    </div>
  );
}
