import { Bell, Check, Radio, RefreshCw, X } from 'lucide-react';
import { Artwork } from './Artwork';
import type { NotificationItem } from '../types/obsidian';

interface NotificationPopoverProps {
  notifications: NotificationItem[];
  checkingDrops: boolean;
  onCheckDrops: () => void;
  onSelectNotification: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
  onClose: () => void;
}

export function NotificationPopover({
  notifications,
  checkingDrops,
  onCheckDrops,
  onSelectNotification,
  onMarkAllRead,
  onClose,
}: NotificationPopoverProps) {
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div
      role="dialog"
      aria-label="Inbox notifications"
      className="fixed lg:absolute bottom-24 left-4 lg:left-2 lg:bottom-[118px] z-50 w-[min(320px,calc(100vw-2rem))] rounded-2xl glass-panel-strong shadow-[0_24px_60px_rgba(0,0,0,0.75)] overflow-hidden animate-obsidian-in"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <Bell className="w-3.5 h-3.5 text-[#F5F5F7]" />
          <span className="text-[13px] font-semibold text-[#F5F5F7]">Inbox</span>
          {unread > 0 && (
            <span className="font-mono text-[10.5px] text-[#9CA3AF] tabular-nums">
              · {unread} new
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {unread > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              title="Mark all read"
              aria-label="Mark all notifications read"
              className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="px-3 py-2 border-b border-white/[0.06]">
        <button
          type="button"
          onClick={onCheckDrops}
          disabled={checkingDrops}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[12px] font-medium text-[#F5F5F7] transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkingDrops ? 'animate-spin' : ''}`} />
          <span>{checkingDrops ? 'Checking artists...' : 'Check for drops'}</span>
        </button>
      </div>

      <div className="max-h-[300px] overflow-y-auto obsidian-scroll divide-y divide-white/[0.05]">
        {notifications.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-[12.5px] text-[#9CA3AF]">Your inbox is quiet.</p>
            <p className="text-[11px] text-[#6B7280] mt-1">
              Artist drops and listening room invites appear here.
            </p>
          </div>
        ) : (
          notifications.map((item) => {
            const isRoomInvite = item.type === 'room_invite';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNotification(item)}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.06] ${
                  item.read ? 'opacity-70' : 'bg-white/[0.02]'
                }`}
              >
                {isRoomInvite ? (
                  <span className="w-10 h-10 rounded-lg bg-white/[0.09] border border-white/[0.14] flex items-center justify-center shrink-0">
                    <Radio className="w-4 h-4 text-[#F5F5F7]" />
                  </span>
                ) : (
                  <Artwork
                    src={item.coverUrl}
                    alt={item.trackTitle}
                    seed={item.trackId}
                    className="w-10 h-10 shrink-0"
                    rounded="rounded-lg"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-medium text-[#F5F5F7] truncate">
                    {isRoomInvite ? item.roomName || item.trackTitle : item.trackTitle}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] truncate">
                    {isRoomInvite
                      ? `Room invite from ${item.inviterName || item.artistName} · Join`
                      : `New drop · ${item.artistName}`}
                  </p>
                </div>
                {!item.read && (
                  <span className="w-2 h-2 rounded-full bg-[var(--obsidian-accent)] shrink-0" />
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
