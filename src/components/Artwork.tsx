import { useState, useEffect } from 'react';
import { Disc3 } from 'lucide-react';
import { pickFallbackCover } from '../utils/covers';
import { safeExternalUrl } from '../utils/music';

interface ArtworkProps {
  src?: string;
  alt: string;
  seed?: string;
  className?: string;
  rounded?: string;
  fallbackIcon?: boolean;
}

export function Artwork({
  src,
  alt,
  seed = 'obsidian',
  className = 'w-full h-full',
  rounded = 'rounded-xl',
  fallbackIcon = false,
}: ArtworkProps) {
  const safeSrc = src?.startsWith('/src/assets/') ? src : safeExternalUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  const resolvedSrc = !safeSrc || failed ? pickFallbackCover(seed) : safeSrc;

  return (
    <div
      className={`relative overflow-hidden bg-[#121216] shrink-0 ${rounded} ${className}`}
    >
      <img
        src={resolvedSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => {
          if (!failed) setFailed(true);
        }}
        className="w-full h-full object-cover transition-opacity duration-200"
      />
      {fallbackIcon && failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40">
          <Disc3 className="w-5 h-5 text-white/60" />
        </div>
      )}
    </div>
  );
}
