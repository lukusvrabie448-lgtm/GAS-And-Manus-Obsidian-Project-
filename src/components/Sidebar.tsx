import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bell,
  Clock,
  Heart,
  Home,
  Library,
  ListPlus,
  Palette,
  Plus,
  Radio,
  Search,
  Settings,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Artwork } from './Artwork';
import { NotificationPopover } from './NotificationPopover';
import type {
  FollowRecord,
  LibraryFilter,
  NavPage,
  NotificationItem,
  Playlist,
  Track,
  TrackSource,
} from '../types/obsidian';

interface SidebarProps {
  activePage: NavPage;
  activePlaylistId: string | null;
  activeArtistKey: string | null;
  onNavigate: (page: NavPage) => void;
  onOpenPlaylist: (playlistId: string) => void;
  onOpenArtist: (source: TrackSource, artistId: string) => void;
  onCreatePlaylist: () => void;
  onOpenImportWizard: () => void;
  playlists: Playlist[];
  follows: FollowRecord[];
  likedCount: number;
  notifications: NotificationItem[];
  checkingDrops: boolean;
  onCheckDrops: () => void;
  onNotificationClick: (item: NotificationItem) => void;
  onMarkAllNotificationsRead: () => void;
  userDisplayName: string;
  userPhotoUrl: string;
  isSignedIn: boolean;
  onOpenAuth: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  savedAlbums?: Array<{ name: string; artistName: string; coverUrl: string; track: Track }>;
  onPlayTrack: (track: Track) => void;
}

export function Sidebar({
  activePage,
  activePlaylistId,
  activeArtistKey,
  onNavigate,
  onOpenPlaylist,
  onOpenArtist,
  onCreatePlaylist,
  onOpenImportWizard,
  playlists,
  follows,
  likedCount,
  notifications,
  checkingDrops,
  onCheckDrops,
  onNotificationClick,
  onMarkAllNotificationsRead,
  userDisplayName,
  userPhotoUrl,
  isSignedIn,
  onOpenAuth,
  mobileOpen,
  onCloseMobile,
  savedAlbums = [],
  onPlayTrack,
}: SidebarProps) {
  const [libraryQuery, setLibraryQuery] = useState('');
  const [showLibSearch, setShowLibSearch] = useState(false);
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('playlists');
  const [sortMode, setSortMode] = useState<'recent' | 'alpha'>('recent');
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filteredPlaylists = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    const list = playlists.filter((p) => !q || p.title.toLowerCase().includes(q));
    if (sortMode === 'alpha') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }, [playlists, libraryQuery, sortMode]);

  const filteredFollows = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    const list = follows.filter((f) => !q || f.artistName.toLowerCase().includes(q));
    if (sortMode === 'alpha') {
      return [...list].sort((a, b) => a.artistName.localeCompare(b.artistName));
    }
    return list;
  }, [follows, libraryQuery, sortMode]);

  const filteredAlbums = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    const list = savedAlbums.filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.artistName.toLowerCase().includes(q)
    );
    if (sortMode === 'alpha') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [savedAlbums, libraryQuery, sortMode]);

  const navItems: Array<{
    key: string;
    page?: NavPage;
    action?: () => void;
    label: string;
    icon: typeof Home;
    badge?: string;
    meta?: string;
  }> = [
    { key: 'home', page: 'home', label: 'Home', icon: Home },
    { key: 'search', page: 'search', label: 'Search', icon: Search },
    {
      key: 'liked',
      page: 'liked',
      label: 'Liked Songs',
      icon: Heart,
      meta: likedCount > 0 ? String(likedCount) : undefined,
    },
    { key: 'recents', page: 'recents', label: 'Recents', icon: Clock },
    { key: 'rooms', page: 'rooms', label: 'Rooms', icon: Radio },
    { key: 'import', action: onOpenImportWizard, label: 'Import Playlist', icon: ListPlus },
    { key: 'themes', page: 'themes', label: 'Themes', icon: Palette },
    { key: 'resolutions', page: 'resolutions', label: 'Resolutions', icon: Sparkles, badge: '2027' },
  ];

  const handleNav = (page: NavPage) => {
    onNavigate(page);
    onCloseMobile();
  };

  const sidebarBody = (
    <div className="flex flex-col h-full bg-[#0C0C10]/95 backdrop-blur-xl border border-white/[0.08] lg:rounded-2xl w-[264px] select-none overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 text-left group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded-lg"
        >
          <span className="w-6 h-6 rounded-full border border-white/25 bg-white/[0.06] flex items-center justify-center shrink-0">
            <span className="w-2 h-2 rounded-full bg-[var(--obsidian-accent)] shadow-[0_0_8px_var(--obsidian-glow)]" />
          </span>
          <span className="font-display text-[17px] font-semibold tracking-tight text-[#F5F5F7] whitespace-nowrap shrink-0">
            Obsidian
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Clean unboxed primary navigation matching reference layout */}
      <nav aria-label="Main navigation" className="px-2.5 space-y-0.5 shrink-0">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.page ? activePage === item.page : false;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                if (item.action) {
                  item.action();
                  onCloseMobile();
                } else if (item.page) {
                  handleNav(item.page);
                }
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-[7px] rounded-xl text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
                isActive
                  ? 'bg-white/[0.09] text-[#F5F5F7]'
                  : 'text-[#9CA3AF] hover:text-[#F5F5F7] hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-[17px] h-[17px] shrink-0 ${isActive ? 'text-[#F5F5F7]' : 'text-[#9CA3AF]'}`}
                  strokeWidth={isActive ? 2.1 : 1.75}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge && (
                <span className="font-mono text-[10px] tracking-wide px-1.5 py-0.5 rounded-md bg-white/[0.08] text-[#F5F5F7]/90 border border-white/[0.08]">
                  {item.badge}
                </span>
              )}
              {item.meta && (
                <span className="font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                  {item.meta}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Library section */}
      <div className="mt-3 pt-3 border-t border-white/[0.06] flex-1 min-h-0 flex flex-col px-2.5">
        <div className="flex items-center justify-between px-2 mb-2.5 shrink-0">
          <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#F5F5F7] tracking-tight">
            <Library className="w-4 h-4 text-[#9CA3AF]" />
            Library
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setShowLibSearch((v) => !v)}
              title="Search library"
              aria-label="Search library"
              className={`p-1.5 rounded-lg transition-colors ${
                showLibSearch || libraryQuery
                  ? 'text-[#F5F5F7] bg-white/[0.08]'
                  : 'text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSortMode((m) => (m === 'recent' ? 'alpha' : 'recent'))}
              title={sortMode === 'recent' ? 'Sort A–Z' : 'Sort Recent'}
              aria-label={`Sort library (${sortMode === 'recent' ? 'Recent' : 'A to Z'})`}
              className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onCreatePlaylist}
              aria-label="Create playlist"
              title="Create playlist"
              className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Collapsible library search */}
        {(showLibSearch || libraryQuery) && (
          <div className="relative px-1 mb-2 shrink-0">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={libraryQuery}
              onChange={(e) => setLibraryQuery(e.target.value)}
              placeholder="Filter library..."
              aria-label="Filter library"
              autoFocus
              className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[12px] text-[#F5F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-white/25"
            />
            {libraryQuery && (
              <button
                type="button"
                onClick={() => setLibraryQuery('')}
                aria-label="Clear filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {/* Library filter chips */}
        <div className="flex items-center gap-1.5 px-1 mb-2.5 overflow-x-auto obsidian-scroll shrink-0">
          {(['playlists', 'albums', 'artists', 'all'] as LibraryFilter[]).map((chip) => {
            const label = chip.charAt(0).toUpperCase() + chip.slice(1);
            const active = libraryFilter === chip;
            return (
              <button
                key={chip}
                type="button"
                onClick={() => setLibraryFilter(chip)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white/[0.16] text-[#F5F5F7]'
                    : 'bg-white/[0.04] text-[#9CA3AF] hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Dense scrollable library rows matching reference screenshot */}
        <div className="flex-1 min-h-0 overflow-y-auto obsidian-scroll space-y-0.5 pr-0.5 pb-3">
          {(libraryFilter === 'all' || libraryFilter === 'playlists') &&
            filteredPlaylists.map((playlist) => {
              const selected = activePage === 'playlist' && activePlaylistId === playlist.id;
              return (
                <button
                  key={playlist.id}
                  type="button"
                  onClick={() => {
                    onOpenPlaylist(playlist.id);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl text-left transition-colors ${
                    selected
                      ? 'bg-white/[0.1] text-white'
                      : 'hover:bg-white/[0.04] text-[#D1D5DB]'
                  }`}
                >
                  <Artwork
                    src={playlist.coverUrl || playlist.tracks[0]?.coverUrl}
                    alt={playlist.title}
                    seed={playlist.id}
                    className="w-10 h-10 shrink-0"
                    rounded="rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-medium truncate text-[#F5F5F7]">
                      {playlist.title}
                    </p>
                    <p className="text-[11px] text-[#9CA3AF] truncate">
                      Playlist · {playlist.tracks.length} songs
                    </p>
                  </div>
                </button>
              );
            })}

          {(libraryFilter === 'all' || libraryFilter === 'artists') &&
            filteredFollows.map((follow) => {
              const selected = activePage === 'artist' && activeArtistKey === follow.key;
              return (
                <button
                  key={follow.key}
                  type="button"
                  onClick={() => {
                    onOpenArtist(follow.source, follow.artistId);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl text-left transition-colors ${
                    selected
                      ? 'bg-white/[0.1] text-white'
                      : 'hover:bg-white/[0.04] text-[#D1D5DB]'
                  }`}
                >
                  <Artwork
                    src={follow.artistAvatar}
                    alt={follow.artistName}
                    seed={follow.key}
                    className="w-10 h-10 shrink-0"
                    rounded="rounded-full"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-medium truncate text-[#F5F5F7]">
                      {follow.artistName}
                    </p>
                    <p className="text-[11px] text-[#9CA3AF] truncate">Artist</p>
                  </div>
                </button>
              );
            })}

          {(libraryFilter === 'all' || libraryFilter === 'albums') &&
            filteredAlbums.map((album) => (
              <button
                key={`${album.name}-${album.artistName}`}
                type="button"
                onClick={() => {
                  onPlayTrack(album.track);
                  onCloseMobile();
                }}
                className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl text-left hover:bg-white/[0.04] transition-colors"
              >
                <Artwork
                  src={album.coverUrl}
                  alt={album.name}
                  seed={album.name}
                  className="w-10 h-10 shrink-0"
                  rounded="rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-medium truncate text-[#F5F5F7]">
                    {album.name}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] truncate">
                    Album · {album.artistName}
                  </p>
                </div>
              </button>
            ))}

          {((libraryFilter === 'playlists' && filteredPlaylists.length === 0) ||
            (libraryFilter === 'artists' && filteredFollows.length === 0) ||
            (libraryFilter === 'albums' && filteredAlbums.length === 0) ||
            (libraryFilter === 'all' &&
              filteredPlaylists.length === 0 &&
              filteredFollows.length === 0 &&
              filteredAlbums.length === 0)) && (
            <div className="px-3 py-6 text-center space-y-2">
              <p className="text-[12px] text-[#9CA3AF]">
                {libraryFilter === 'artists'
                  ? 'Follow artists to track new drops here.'
                  : libraryFilter === 'albums'
                    ? 'Play or like tracks to collect albums.'
                    : 'No playlists yet. Create one or import a list.'}
              </p>
              {libraryFilter === 'playlists' && (
                <button
                  type="button"
                  onClick={onOpenImportWizard}
                  className="text-[11.5px] font-medium text-[#F5F5F7] underline underline-offset-2"
                >
                  Import playlist
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom pinned bar */}
      <div className="relative px-2.5 py-2.5 border-t border-white/[0.07] bg-[#0A0A0E] shrink-0">
        {notifOpen && (
          <NotificationPopover
            notifications={notifications}
            checkingDrops={checkingDrops}
            onCheckDrops={onCheckDrops}
            onSelectNotification={(n) => {
              onNotificationClick(n);
              setNotifOpen(false);
            }}
            onMarkAllRead={onMarkAllNotificationsRead}
            onClose={() => setNotifOpen(false)}
          />
        )}

        <div className="flex items-center justify-between gap-1 mb-1.5">
          <button
            type="button"
            onClick={() => handleNav('settings')}
            className={`flex-1 flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
              activePage === 'settings'
                ? 'bg-white/[0.1] text-white'
                : 'text-[#9CA3AF] hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
            className="relative p-2 rounded-xl text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F5F5F7] text-[#08080A] font-mono text-[9.5px] font-semibold flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={isSignedIn ? () => handleNav('settings') : onOpenAuth}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.06] transition-colors text-left"
        >
          {userPhotoUrl ? (
            <img
              src={userPhotoUrl}
              alt={userDisplayName}
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover shrink-0"
            />
          ) : (
            <span className="w-7 h-7 rounded-full bg-white/[0.09] flex items-center justify-center shrink-0">
              <UserIcon className="w-3.5 h-3.5 text-[#F5F5F7]" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-[#F5F5F7] truncate">
              {isSignedIn ? userDisplayName : 'Sign in to Obsidian'}
            </p>
            <p className="text-[10.5px] text-[#9CA3AF] truncate">
              {isSignedIn ? 'Cloud sync active' : 'Rooms, library & 2027 goals'}
            </p>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-full shrink-0 p-2.5 pr-0">{sidebarBody}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
