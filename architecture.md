# Architecture and visual direction

## Architecture

The product remains the uploaded React 19 + TypeScript + Vite 8 + Tailwind 4 music app with its existing Express server (`server.ts`) for catalog, lyrics, playlist-import, live-event, and stream-proxy routes. The dev server listens on the configured `PORT` (default 3000), serves relative API paths, and exposes Vite through the same process. Existing Firebase Authentication and Firestore integrations remain untouched; no credentials or stored user data are changed as part of this visual refresh. Preserve current library, player, search, room, settings, theme, and goals behavior.

Keep the existing folder structure and dependencies. The work is focused on visual styling, responsive layout, typography, and the app’s own logo/favicon. Primary view state currently lives in the client and uses `/`; keep that route and its APIs unchanged. The platform-managed preview serves this app on port 3000.

## Design — Matte Black

- **Design Movement:** A modern listening room with the quiet precision of a studio console and the rich typography of a record sleeve.
- **Core Principles:** True matte-black surfaces; crisp platinum text and controls; artwork remains the primary color; a distinctive typographic voice that stays comfortable to read.
- **Color Philosophy:** Use near-black for the canvas, panels, navigation and player dock, with no blue-green or colored background cast. Warm off-white and brushed-platinum details provide contrast; colorful album covers retain their natural color and remain the main visual variation.
- **Layout Paradigm:** A slim navigation rail frames an open, album-first listening canvas. The featured record leads, with collection and discovery organized as curated shelves; the persistent player stays immediately accessible.
- **Signature Elements:** The supplied interlocking orbital mark in light ink on transparent; restrained spindle/record references; small catalogue labels and fine dividers against black.
- **Interaction Philosophy:** Clear hit areas, no hidden essential actions, restrained hover states, and generous focus indication. Playback controls remain accessible from a persistent dock; mobile reduces chrome without sacrificing play/skip/seek.
- **Animation:** Short, low-amplitude transitions (140–220 ms) on hover, selection, and content entry; no continuous animation except a subtle playback indicator. Respect `prefers-reduced-motion`.
- **Typography System:** Fraunces brings character to display headings and selected editorial moments; Space Grotesk keeps navigation, controls and track metadata clean and legible; DM Mono is reserved for catalogue codes, timestamps and technical labels.
- **Brand Essence:** A personal listening archive for people who care about both the record and the ritual. Personality: collected, tactile, quietly modern.
- **Brand Voice:** Short, human, music-first. Examples: “Your records, in rotation.” and “A new side to explore.” Avoid generic welcome filler.
- **Wordmark & Logo:** Keep the Obsidian name and use the user-supplied orbital image as the mark across the sidebar, mobile header, browser icon and project branding metadata. Convert the white background to transparency and render the black motif in warm platinum so it remains legible on matte black.
- **Signature Brand Color:** Matte black `#090909`, supported by near-black panels and platinum `#D8D4CB` accents.
