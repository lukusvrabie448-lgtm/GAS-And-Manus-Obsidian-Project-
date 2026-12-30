import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { ExternalLink, Maximize2, Minimize2, PlaySquare } from 'lucide-react';
import { isValidYouTubeVideoId, pickNearestYouTubeRate } from '../utils/youtube';
import type { Track } from '../types/obsidian';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          width?: string | number;
          height?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

export interface YouTubePlayerHandle {
  loadAndPlay: (videoId: string, startSeconds?: number) => void;
  play: () => void;
  pause: () => void;
  stop: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (unitVolume: number, muted: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
}

interface YouTubePlayerBridgeProps {
  activeTrack: Track | null;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  expanded: boolean;
  drawerOpen?: boolean;
  embedError?: number | null;
  onToggleExpanded: () => void;
  onStateChange: (state: { playing: boolean; buffering: boolean }) => void;
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onEnded: () => void;
  onError: (code: number) => void;
}

let ytApiPromise: Promise<void> | null = null;

function ensureYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevCallback === 'function') prevCallback();
      resolve();
    };
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API'));
      };
      document.head.appendChild(script);
    }
    window.setTimeout(() => {
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve();
      }
    }, 10000);
  });

  return ytApiPromise;
}

export const YouTubePlayerBridge = forwardRef<YouTubePlayerHandle, YouTubePlayerBridgeProps>(
  function YouTubePlayerBridge(
    {
      activeTrack,
      volume,
      isMuted,
      playbackRate,
      expanded,
      drawerOpen = false,
      embedError = null,
      onToggleExpanded,
      onStateChange,
      onTimeUpdate,
      onEnded,
      onError,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const readyRef = useRef<boolean>(false);
    const pendingVideoRef = useRef<{ videoId: string; startSeconds: number } | null>(null);
    const [apiError, setApiError] = useState<string | null>(null);

    const callbacksRef = useRef({
      onStateChange,
      onTimeUpdate,
      onEnded,
      onError,
    });
    callbacksRef.current = { onStateChange, onTimeUpdate, onEnded, onError };

    const isYouTubeActive = activeTrack?.source === 'youtube';

    // Initialize official YouTube IFrame player when a YouTube track is active,
    // and destroy it when switching away so the detached iframe reference is never reused.
    useEffect(() => {
      if (!isYouTubeActive) {
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Ignore teardown errors.
          }
          playerRef.current = null;
          readyRef.current = false;
        }
        return;
      }
      if (playerRef.current || !mountRef.current) return;
      let cancelled = false;

      ensureYouTubeIframeApi()
        .then(() => {
          if (cancelled || !mountRef.current || !window.YT?.Player) return;
          setApiError(null);
          playerRef.current = new window.YT.Player(mountRef.current, {
            width: '100%',
            height: '100%',
            videoId:
              activeTrack && isValidYouTubeVideoId(activeTrack.id)
                ? activeTrack.id
                : undefined,
            playerVars: {
              autoplay: 1,
              controls: 1,
              modestbranding: 1,
              rel: 0,
              playsinline: 1,
              origin: window.location.origin,
            },
            events: {
              onReady: (event) => {
                readyRef.current = true;
                const p = event.target;
                p.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
                if (isMuted) p.mute();
                else p.unMute();
                p.setPlaybackRate(pickNearestYouTubeRate(playbackRate));

                if (pendingVideoRef.current) {
                  const { videoId, startSeconds } = pendingVideoRef.current;
                  pendingVideoRef.current = null;
                  p.loadVideoById({ videoId, startSeconds });
                }
              },
              onStateChange: (event) => {
                const YTState = window.YT?.PlayerState;
                if (!YTState) return;
                if (event.data === YTState.PLAYING) {
                  callbacksRef.current.onStateChange({ playing: true, buffering: false });
                } else if (event.data === YTState.PAUSED) {
                  callbacksRef.current.onStateChange({ playing: false, buffering: false });
                } else if (event.data === YTState.BUFFERING) {
                  callbacksRef.current.onStateChange({ playing: true, buffering: true });
                } else if (event.data === YTState.ENDED) {
                  callbacksRef.current.onStateChange({ playing: false, buffering: false });
                  callbacksRef.current.onEnded();
                }
              },
              onError: (event) => {
                callbacksRef.current.onStateChange({ playing: false, buffering: false });
                callbacksRef.current.onError(event.data);
              },
            },
          });
        })
        .catch(() => {
          if (!cancelled) {
            setApiError('Unable to load YouTube player.');
          }
        });

      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isYouTubeActive]);

    // Sync volume / mute / speed into active YT player
    useEffect(() => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      p.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
      if (isMuted) p.mute();
      else p.unMute();
    }, [volume, isMuted]);

    useEffect(() => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      p.setPlaybackRate(pickNearestYouTubeRate(playbackRate));
    }, [playbackRate]);

    // Poll current time & duration while a YouTube track is active
    useEffect(() => {
      if (!isYouTubeActive) return;
      const timer = window.setInterval(() => {
        const p = playerRef.current;
        if (!p || !readyRef.current) return;
        const ct = Number(p.getCurrentTime?.() ?? 0);
        const dur = Number(p.getDuration?.() ?? 0);
        if (Number.isFinite(ct) && Number.isFinite(dur)) {
          callbacksRef.current.onTimeUpdate(Math.max(0, ct), Math.max(0, dur));
        }
      }, 250);
      return () => window.clearInterval(timer);
    }, [isYouTubeActive]);

    // Cleanup on unmount
    useEffect(() => {
      return () => {
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Ignore teardown errors.
          }
          playerRef.current = null;
          readyRef.current = false;
        }
      };
    }, []);

    useImperativeHandle(ref, () => ({
      loadAndPlay(videoId: string, startSeconds = 0) {
        if (!isValidYouTubeVideoId(videoId)) return;
        if (playerRef.current && readyRef.current) {
          playerRef.current.loadVideoById({ videoId, startSeconds });
          playerRef.current.setPlaybackRate(pickNearestYouTubeRate(playbackRate));
        } else {
          pendingVideoRef.current = { videoId, startSeconds };
        }
      },
      play() {
        if (playerRef.current && readyRef.current) playerRef.current.playVideo();
      },
      pause() {
        if (playerRef.current && readyRef.current) playerRef.current.pauseVideo();
      },
      stop() {
        if (playerRef.current && readyRef.current) playerRef.current.stopVideo();
      },
      seekTo(seconds: number) {
        if (playerRef.current && readyRef.current) {
          playerRef.current.seekTo(Math.max(0, seconds), true);
        }
      },
      setVolume(unitVolume: number, muted: boolean) {
        if (playerRef.current && readyRef.current) {
          playerRef.current.setVolume(Math.round(Math.max(0, Math.min(1, unitVolume)) * 100));
          if (muted) playerRef.current.mute();
          else playerRef.current.unMute();
        }
      },
      setPlaybackRate(rate: number) {
        if (playerRef.current && readyRef.current) {
          playerRef.current.setPlaybackRate(pickNearestYouTubeRate(rate));
        }
      },
      getCurrentTime() {
        if (playerRef.current && readyRef.current) {
          return Number(playerRef.current.getCurrentTime?.() ?? 0);
        }
        return 0;
      },
      getDuration() {
        if (playerRef.current && readyRef.current) {
          return Number(playerRef.current.getDuration?.() ?? 0);
        }
        return 0;
      },
    }));

    if (!isYouTubeActive) {
      return null;
    }

    const watchUrl =
      activeTrack && isValidYouTubeVideoId(activeTrack.id)
        ? `https://www.youtube.com/watch?v=${activeTrack.id}`
        : null;

    const errorText =
      embedError === 101 || embedError === 150
        ? 'Embedding disabled by uploader.'
        : embedError !== null
          ? 'Video unavailable for embedded playback.'
          : apiError;

    return (
      <div
        data-testid="youtube-iframe-card"
        className={`fixed z-30 bottom-[96px] sm:bottom-[104px] rounded-2xl glass-panel-strong shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden transition-all duration-200 ${
          drawerOpen ? 'right-3 xl:right-[416px]' : 'right-3'
        } ${
          expanded ? 'w-[min(360px,calc(100vw-1.5rem))]' : 'w-[228px]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/[0.08] bg-[#0B0B0F]">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D1D5DB] truncate">
            <PlaySquare className="w-3.5 h-3.5 shrink-0 text-[#F5F5F7]" />
            <span className="truncate">YouTube Player</span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {watchUrl && (
              <a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open on YouTube"
                aria-label="Open on YouTube"
                className="p-1 rounded-md text-[#9CA3AF] hover:text-white hover:bg-white/[0.08]"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={onToggleExpanded}
              title={expanded ? 'Compact player' : 'Expand player'}
              aria-label={expanded ? 'Compact YouTube player' : 'Expand YouTube player'}
              className="p-1 rounded-md text-[#9CA3AF] hover:text-white hover:bg-white/[0.08]"
            >
              {expanded ? (
                <Minimize2 className="w-3 h-3" />
              ) : (
                <Maximize2 className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        <div className="relative w-full aspect-video bg-black">
          <div ref={mountRef} className="w-full h-full" />
          {errorText && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center bg-[#0B0B0F]/95">
              <p className="text-[11px] leading-snug text-[#D1D5DB]">{errorText}</p>
              {watchUrl && (
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.1] hover:bg-white/[0.16] text-[10.5px] font-medium text-[#F5F5F7] border border-white/[0.12] transition-colors"
                >
                  <ExternalLink className="w-2.5 h-2.5" />
                  Open on YouTube
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
);
