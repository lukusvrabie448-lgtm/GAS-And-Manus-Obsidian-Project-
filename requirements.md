# Product requirements

## User request

Refresh the uploaded Obsidian song-player app, replace its logo with the image supplied by the owner, and show the owner the updated app. The latest visual direction is full Matte Black with a less plain, more expressive typography system. Treat this as a visual redesign: do not remove established features or change the app’s identity/name.

## Existing behavior to preserve

- Discover/search music sources and play tracks through the existing player.
- Keep track navigation, progress seeking, volume, shuffle/repeat, queue, lyrics, equalizer, speed/pitch, and the mobile player controls.
- Preserve likes, playlists, recents, albums, artist follows, discovery filters, notifications, live listening rooms, themes, settings, and listening goals.
- Preserve Firebase Authentication/Firestore and existing server endpoints; do not mutate Firebase records or introduce a replacement backend during this task.
- Keep desktop and mobile navigation responsive and usable.

## Visual acceptance

- Use a matte-black base for the whole interface: shell, panels, navigation, player dock, and page backgrounds should be neutral black/near-black rather than blue-green; use restrained platinum details while leaving album art in its natural colors.
- Use the owner-supplied orbital image as the app mark across navigation, mobile header, browser favicon, and project branding metadata. Remove its white canvas for transparent display on black.
- Give headings a more expressive display typeface, with clean, readable UI text and restrained monospace metadata.
- Apply the refresh consistently without turning controls into nonfunctional decoration.
- Validate the managed preview on desktop and mobile, then provide a preview link/screenshots.

## Scope and external effects

- Preview-only delivery; the owner has not requested public publishing or changes to the existing Firebase project.
- Keep the existing route/API contracts and external service setup. Report any credentials or external-service limitations encountered during preview rather than replacing them speculatively.
