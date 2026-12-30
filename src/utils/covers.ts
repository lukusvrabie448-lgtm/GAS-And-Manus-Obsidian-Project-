export const OBSIDIAN_COVERS = {
  heroVinyl: '/src/assets/images/obsidian_hero_vinyl_1798660605677.jpg',
  monolith: '/src/assets/images/obsidian_cover_monolith_1798660606152.jpg',
  chrome: '/src/assets/images/obsidian_cover_chrome_1798660606775.jpg',
  acoustic: '/src/assets/images/obsidian_cover_acoustic_1798660606920.jpg',
  midnight: '/src/assets/images/obsidian_cover_midnight_1798660607403.jpg',
} as const;

const COVER_LIST = [
  OBSIDIAN_COVERS.heroVinyl,
  OBSIDIAN_COVERS.monolith,
  OBSIDIAN_COVERS.chrome,
  OBSIDIAN_COVERS.acoustic,
  OBSIDIAN_COVERS.midnight,
];

export function pickFallbackCover(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return COVER_LIST[hash % COVER_LIST.length];
}
