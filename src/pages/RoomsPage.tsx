import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronUp,
  Copy,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { Artwork } from '../components/Artwork';
import { formatTime } from '../utils/music';
import type {
  DirectoryUser,
  RoomDoc,
  RoomQueueItem,
  Track,
} from '../types/obsidian';

interface RoomsPageProps {
  isSignedIn: boolean;
  currentUserId: string | null;
  currentUserName: string;
  rooms: RoomDoc[];
  activeRoom: RoomDoc | null;
  roomQueue: RoomQueueItem[];
  currentTrack: Track | null;
  isPlaying: boolean;
  onRequireAuth: () => void;
  onSelectRoom: (roomId: string | null) => void;
  onCreateRoom: (params: { name: string; description: string; isPublic: boolean }) => Promise<void>;
  onJoinRoomById: (roomId: string) => Promise<void>;
  onLeaveRoom: (roomId: string) => Promise<void>;
  onDeleteRoom: (roomId: string) => Promise<void>;
  onLookupUsers: (query: string) => Promise<DirectoryUser[]>;
  onInviteUser: (room: RoomDoc, invitee: DirectoryUser) => Promise<void>;
  onAddTrackToQueue: (roomId: string, track: Track) => Promise<void>;
  onToggleVote: (roomId: string, item: RoomQueueItem) => Promise<void>;
  onRemoveQueueItem: (roomId: string, queueItemId: string) => Promise<void>;
  onHostPlayTopVoted: () => Promise<void>;
  onHostTogglePlay: () => Promise<void>;
  onSyncWithRoom: () => Promise<void>;
}

export function RoomsPage({
  isSignedIn,
  currentUserId,
  rooms,
  activeRoom,
  roomQueue,
  currentTrack,
  isPlaying,
  onRequireAuth,
  onSelectRoom,
  onCreateRoom,
  onJoinRoomById,
  onLeaveRoom,
  onDeleteRoom,
  onLookupUsers,
  onInviteUser,
  onAddTrackToQueue,
  onToggleVote,
  onRemoveQueueItem,
  onHostPlayTopVoted,
  onHostTogglePlay,
  onSyncWithRoom,
}: RoomsPageProps) {
  // Create / join state
  const [roomName, setRoomName] = useState('');
  const [roomDesc, setRoomDesc] = useState('');
  const [roomPublic, setRoomPublic] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);

  // Active room invite state
  const [inviteQuery, setInviteQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResults, setLookupResults] = useState<DirectoryUser[] | null>(null);
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Active room queue search state
  const [trackQuery, setTrackQuery] = useState('');
  const [trackResults, setTrackResults] = useState<Track[]>([]);
  const [searchingTracks, setSearchingTracks] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);

  const groupedRooms = useMemo(() => {
    const mine: RoomDoc[] = [];
    const invited: RoomDoc[] = [];
    const discover: RoomDoc[] = [];
    for (const r of rooms) {
      if (currentUserId && r.memberUids.includes(currentUserId)) {
        mine.push(r);
      } else if (currentUserId && r.invitedUids.includes(currentUserId)) {
        invited.push(r);
      } else if (r.isPublic) {
        discover.push(r);
      }
    }
    return { mine, invited, discover };
  }, [rooms, currentUserId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    if (!roomName.trim()) return;
    setCreating(true);
    try {
      await onCreateRoom({
        name: roomName.trim(),
        description: roomDesc.trim(),
        isPublic: roomPublic,
      });
      setRoomName('');
      setRoomDesc('');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    const clean = joinCode.trim();
    if (!clean) return;
    setJoining(true);
    try {
      await onJoinRoomById(clean);
      setJoinCode('');
    } finally {
      setJoining(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteQuery.trim()) return;
    setLookupLoading(true);
    setLookupResults(null);
    try {
      const found = await onLookupUsers(inviteQuery.trim());
      setLookupResults(found);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSearchTracks = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = trackQuery.trim();
    if (!q) return;
    setSearchingTracks(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as { tracks?: Track[] };
      setTrackResults(Array.isArray(data.tracks) ? data.tracks.slice(0, 8) : []);
    } catch {
      setTrackResults([]);
    } finally {
      setSearchingTracks(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="space-y-6 animate-obsidian-in">
        <div>
          <h1 className="font-display text-[32px] font-semibold tracking-tight text-[#F5F5F7]">
            Listening Rooms
          </h1>
          <p className="text-[13.5px] text-[#9CA3AF] mt-1">
            Listen together in real time with a shared, voted playback queue.
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-3xl glass-panel p-8 sm:p-10 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/[0.1] flex items-center justify-center">
              <Radio className="w-5 h-5 text-[#F5F5F7]" />
            </div>
            <h2 className="font-display text-[22px] font-semibold text-[#F5F5F7]">
              Sign in to create or join a room
            </h2>
            <p className="text-[13.5px] text-[#9CA3AF] leading-relaxed max-w-[520px]">
              Listening rooms sync live through Cloud Firestore so you can verify and invite Obsidian friends straight to their inbox, queue tracks together, and vote on what plays next.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-6 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold hover:scale-[1.02] active:scale-[0.98] transition-transform"
            >
              Sign in to Obsidian
            </button>
          </div>

          <div className="lg:col-span-5 rounded-3xl glass-panel p-6 sm:p-7 space-y-4 flex flex-col justify-center">
            <div className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/[0.09] flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4 text-[#F5F5F7]" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Verified inbox invites</p>
                <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                  Look up members by exact email or display name before sending an invite.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/[0.09] flex items-center justify-center shrink-0">
                <ChevronUp className="w-4 h-4 text-[#F5F5F7]" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Democratic live queue</p>
                <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                  Anyone in the room can add songs and upvote tracks to reorder what plays next.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-xl bg-white/[0.06] border border-white/[0.09] flex items-center justify-center shrink-0">
                <Radio className="w-4 h-4 text-[#F5F5F7]" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-[#F5F5F7]">Host-synced playback</p>
                <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                  Members automatically stay in step when the host plays, pauses, or advances tracks.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active Room View
  if (activeRoom) {
    const isHost = activeRoom.hostUid === currentUserId;
    const isMember = currentUserId ? activeRoom.memberUids.includes(currentUserId) : false;

    return (
      <div className="space-y-6 animate-obsidian-in">
        {/* Room Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectRoom(null)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[12.5px] font-medium text-[#D1D5DB] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Rooms
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(activeRoom.id);
                setCopiedId(true);
                window.setTimeout(() => setCopiedId(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[12px] font-mono text-[#D1D5DB] transition-colors"
            >
              {copiedId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId ? 'Copied code' : activeRoom.id.slice(0, 8)}</span>
            </button>
            {isHost ? (
              <button
                type="button"
                onClick={() => void onDeleteRoom(activeRoom.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.12] text-[12px] font-medium text-[#D1D5DB] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>End Room</span>
              </button>
            ) : isMember ? (
              <button
                type="button"
                onClick={() => void onLeaveRoom(activeRoom.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.12] text-[12px] font-medium text-[#D1D5DB] transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Leave</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onJoinRoomById(activeRoom.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[12px] font-semibold"
              >
                Join Room
              </button>
            )}
          </div>
        </div>

        {/* Now Playing Room Banner */}
        <section className="rounded-3xl glass-panel p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <Artwork
              src={activeRoom.currentTrack?.coverUrl || currentTrack?.coverUrl}
              alt={activeRoom.name}
              seed={activeRoom.id}
              className="w-20 h-20 shrink-0"
              rounded="rounded-2xl"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#9CA3AF]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.08] text-[#F5F5F7]">
                  <Radio className="w-3 h-3" />
                  Live
                </span>
                <span>{activeRoom.isPublic ? 'Public' : 'Private'}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {activeRoom.memberUids.length}
                </span>
                {isHost && (
                  <>
                    <span>·</span>
                    <span className="text-[#F5F5F7]">Host</span>
                  </>
                )}
              </div>
              <h1 className="font-display text-[26px] sm:text-[30px] font-semibold tracking-tight text-[#F5F5F7] truncate mt-1">
                {activeRoom.name}
              </h1>
              <p className="text-[13px] text-[#9CA3AF] truncate">
                {activeRoom.currentTrack
                  ? `${activeRoom.playbackState === 'playing' ? 'Playing' : 'Paused'}: ${activeRoom.currentTrack.title} — ${activeRoom.currentTrack.artistName}`
                  : activeRoom.description || `Hosted by ${activeRoom.hostName}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isHost ? (
              <>
                <button
                  type="button"
                  onClick={() => void onHostTogglePlay()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold hover:scale-[1.02] transition-transform"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-4 h-4" fill="currentColor" />
                      <span>Pause Room</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" fill="currentColor" />
                      <span>Play Room</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void onHostPlayTopVoted()}
                  disabled={roomQueue.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[12.5px] font-medium text-[#F5F5F7] disabled:opacity-40"
                >
                  <span>Play Top Voted</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void onSyncWithRoom()}
                disabled={!activeRoom.currentTrack}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold disabled:opacity-40"
              >
                <Radio className="w-4 h-4" />
                <span>Sync Playback</span>
              </button>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Shared Voted Queue */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-3xl glass-panel p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-[18px] font-semibold text-[#F5F5F7]">
                    Shared Queue
                  </h2>
                  <p className="text-[12px] text-[#9CA3AF]">
                    Highest-voted tracks rise to the top automatically
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
                  {roomQueue.length} queued
                </span>
              </div>

              {roomQueue.length === 0 ? (
                <div className="py-10 text-center rounded-2xl border border-dashed border-white/[0.1]">
                  <p className="text-[13px] text-[#D1D5DB]">Queue is empty</p>
                  <p className="text-[12px] text-[#9CA3AF] mt-1">
                    Search on the right to add the first track for everyone to vote on.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {roomQueue.map((item, idx) => {
                    const hasVoted = currentUserId ? item.voterUids.includes(currentUserId) : false;
                    const canRemove =
                      isHost || (currentUserId && item.addedByUid === currentUserId);
                    return (
                      <div
                        key={item.queueItemId}
                        className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] transition-colors"
                      >
                        <span className="font-mono text-[11px] text-[#6B7280] w-5 text-center tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <Artwork
                          src={item.coverUrl}
                          alt={item.title}
                          seed={item.id}
                          className="w-11 h-11 shrink-0"
                          rounded="rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium text-[#F5F5F7] truncate">
                            {item.title}
                          </p>
                          <p className="text-[11.5px] text-[#9CA3AF] truncate">
                            {item.artistName} · added by {item.addedByName} · {formatTime(item.duration)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void onToggleVote(activeRoom.id, item)}
                            aria-label={hasVoted ? 'Remove vote' : 'Upvote track'}
                            aria-pressed={hasVoted}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[12px] font-mono tabular-nums transition-colors ${
                              hasVoted
                                ? 'bg-[var(--obsidian-accent)] text-[#08080A] border-transparent font-semibold'
                                : 'bg-white/[0.04] text-[#D1D5DB] border-white/[0.1] hover:bg-white/[0.09]'
                            }`}
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>{item.voteCount}</span>
                          </button>

                          {canRemove && (
                            <button
                              type="button"
                              onClick={() => void onRemoveQueueItem(activeRoom.id, item.queueItemId)}
                              aria-label="Remove from queue"
                              className="p-1.5 rounded-full text-[#9CA3AF] hover:text-white hover:bg-white/[0.08] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Add Track + Invite Friends */}
          <div className="lg:col-span-5 space-y-4">
            {/* Search & Add Song */}
            <div className="rounded-3xl glass-panel p-5 space-y-3">
              <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7]">
                Add to Queue
              </h2>
              <form onSubmit={(e) => void handleSearchTracks(e)} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={trackQuery}
                    onChange={(e) => setTrackQuery(e.target.value)}
                    placeholder="Search Audius tracks..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[12.5px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searchingTracks}
                  className="px-4 py-2 rounded-xl bg-white/[0.09] hover:bg-white/[0.14] text-[12.5px] font-medium text-[#F5F5F7] shrink-0"
                >
                  {searchingTracks ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
                </button>
              </form>

              {trackResults.length > 0 && (
                <div className="space-y-1.5 max-h-[240px] overflow-y-auto obsidian-scroll pr-1">
                  {trackResults.map((tr) => {
                    const key = `${tr.source}:${tr.id}`;
                    return (
                      <div
                        key={key}
                        className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] transition-colors"
                      >
                        <Artwork
                          src={tr.coverUrl}
                          alt={tr.title}
                          seed={tr.id}
                          className="w-9 h-9 shrink-0"
                          rounded="rounded-md"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-medium text-[#F5F5F7] truncate">
                            {tr.title}
                          </p>
                          <p className="text-[11px] text-[#9CA3AF] truncate">{tr.artistName}</p>
                        </div>
                        <button
                          type="button"
                          disabled={addingKey === key}
                          onClick={async () => {
                            setAddingKey(key);
                            try {
                              await onAddTrackToQueue(activeRoom.id, tr);
                            } finally {
                              setAddingKey(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-medium text-[#F5F5F7] shrink-0"
                        >
                          {addingKey === key ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Plus className="w-3 h-3" />
                          )}
                          Add
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Invite via Database Lookup */}
            <div className="rounded-3xl glass-panel p-5 space-y-3">
              <div>
                <h2 className="font-display text-[17px] font-semibold text-[#F5F5F7] flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#D1D5DB]" />
                  Invite Listeners
                </h2>
                <p className="text-[11.5px] text-[#9CA3AF] mt-0.5">
                  Checks Obsidian’s database and sends an invite straight to their notification inbox.
                </p>
              </div>

              <form onSubmit={(e) => void handleLookup(e)} className="flex gap-2">
                <input
                  type="text"
                  value={inviteQuery}
                  onChange={(e) => setInviteQuery(e.target.value)}
                  placeholder="Exact email or display name"
                  className="flex-1 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[12.5px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
                />
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="px-4 py-2 rounded-xl bg-white/[0.09] hover:bg-white/[0.14] text-[12.5px] font-medium text-[#F5F5F7] shrink-0"
                >
                  {lookupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Check'}
                </button>
              </form>

              {lookupResults !== null && lookupResults.length === 0 && (
                <p className="text-[12px] text-[#9CA3AF] px-1">
                  No Obsidian user found for “{inviteQuery}”. Ask them to sign in once so their profile appears.
                </p>
              )}

              {lookupResults && lookupResults.length > 0 && (
                <div className="space-y-1.5">
                  {lookupResults.map((person) => {
                    const alreadyIn = activeRoom.memberUids.includes(person.uid);
                    const alreadyInvited = activeRoom.invitedUids.includes(person.uid);
                    return (
                      <div
                        key={person.uid}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07]"
                      >
                        {person.photoURL ? (
                          <img
                            src={person.photoURL}
                            alt={person.displayName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <span className="w-8 h-8 rounded-full bg-white/[0.1] flex items-center justify-center text-[11px] font-semibold text-[#F5F5F7] shrink-0">
                            {person.displayName.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-medium text-[#F5F5F7] truncate">
                            {person.displayName}
                          </p>
                          <p className="text-[11px] text-[#9CA3AF]">
                            {alreadyIn ? 'Already in room' : alreadyInvited ? 'Invite sent' : 'Verified Obsidian user'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyIn || invitingUid === person.uid}
                          onClick={async () => {
                            setInvitingUid(person.uid);
                            try {
                              await onInviteUser(activeRoom, person);
                            } finally {
                              setInvitingUid(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[11.5px] font-semibold disabled:opacity-40 shrink-0"
                        >
                          {invitingUid === person.uid ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          <span>{alreadyInvited ? 'Resend' : 'Invite'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Lobby View
  return (
    <div className="space-y-6 animate-obsidian-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[32px] font-semibold tracking-tight text-[#F5F5F7]">
            Listening Rooms
          </h1>
          <p className="text-[13.5px] text-[#9CA3AF] mt-1">
            Create a synchronized room, invite friends by inbox, and vote on the next song.
          </p>
        </div>
      </div>

      {/* Create & Join row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="lg:col-span-8 rounded-3xl glass-panel p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[18px] font-semibold text-[#F5F5F7]">
              Start a Room
            </h2>
            <button
              type="button"
              onClick={() => setRoomPublic((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/[0.1] text-[11.5px] text-[#D1D5DB]"
            >
              {roomPublic ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              <span>{roomPublic ? 'Public' : 'Invite only'}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Room name (e.g. Late Night Vinyl)"
              maxLength={80}
              className="px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
            />
            <input
              type="text"
              value={roomDesc}
              onChange={(e) => setRoomDesc(e.target.value)}
              placeholder="Short vibe note (optional)"
              maxLength={200}
              className="px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
            />
          </div>
          <button
            type="submit"
            disabled={creating || !roomName.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--obsidian-accent)] text-[#08080A] text-[13px] font-semibold hover:scale-[1.02] active:scale-[0.98] transition-transform disabled:opacity-40"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>Create Room</span>
          </button>
        </form>

        <form
          onSubmit={(e) => void handleJoinCode(e)}
          className="lg:col-span-4 rounded-3xl glass-panel p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="space-y-2">
            <h2 className="font-display text-[18px] font-semibold text-[#F5F5F7]">
              Join by Code
            </h2>
            <p className="text-[12px] text-[#9CA3AF]">
              Paste a shared room ID from a friend.
            </p>
          </div>
          <div className="space-y-2.5">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Room ID"
              className="w-full px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.1] text-[13px] font-mono text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/30"
            />
            <button
              type="submit"
              disabled={joining || !joinCode.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.09] hover:bg-white/[0.15] border border-white/[0.12] text-[13px] font-medium text-[#F5F5F7] disabled:opacity-40"
            >
              {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
              <span>Join Room</span>
            </button>
          </div>
        </form>
      </div>

      {/* Room Sections */}
      {[
        { title: 'Invited to You', list: groupedRooms.invited, cta: 'Accept & Join' },
        { title: 'Your Rooms', list: groupedRooms.mine, cta: 'Open Room' },
        { title: 'Public Sessions', list: groupedRooms.discover, cta: 'Join Room' },
      ].map((section) =>
        section.list.length > 0 ? (
          <section key={section.title} className="space-y-3">
            <h2 className="font-display text-[19px] font-semibold text-[#F5F5F7]">
              {section.title}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {section.list.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => onSelectRoom(room.id)}
                  className="rounded-2xl glass-panel glass-card-hover p-4 flex items-center gap-3.5 text-left"
                >
                  <Artwork
                    src={room.currentTrack?.coverUrl}
                    alt={room.name}
                    seed={room.id}
                    className="w-14 h-14 shrink-0"
                    rounded="rounded-xl"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                      {room.name}
                    </p>
                    <p className="text-[11.5px] text-[#9CA3AF] truncate">
                      Hosted by {room.hostName} · {room.memberUids.length} listening
                    </p>
                    <p className="text-[11px] text-[#D1D5DB] mt-1 font-medium">
                      {section.cta} →
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null
      )}

      {rooms.length === 0 && (
        <div className="rounded-3xl border border-dashed border-white/[0.1] p-10 text-center">
          <p className="text-[14px] font-medium text-[#D1D5DB]">No active listening rooms yet</p>
          <p className="text-[12.5px] text-[#9CA3AF] mt-1">
            Start the first session above and invite your friends.
          </p>
        </div>
      )}
    </div>
  );
}
