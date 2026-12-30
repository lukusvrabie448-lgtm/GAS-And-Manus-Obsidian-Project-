interface ObsidianMarkProps {
  size?: number;
  className?: string;
}

export function ObsidianMark({ size = 28, className = '' }: ObsidianMarkProps) {
  return (
    <img
      src="/obsidian-logo.png"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={`object-contain ${className}`}
      decoding="async"
      draggable={false}
    />
  );
}
