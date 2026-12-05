# Campfire — Firewood

Faithful recreation of [screen.toys/firewood](https://screen.toys/firewood/) for Project Campfire, with stage-2 campfire lighting and saved progress.

## Scope

- Reference visuals/interaction (scanned stump, axe, wood, gobo, audio, split pipeline)
- Loading + hint UI (no App Store / credit overlays)
- Clock-driven day → dusk → night (or Light menu / `?time=day|dusk|night`)
- Camera headlamp at night
- **Stage 2:** after wood is stacked, **Light campfire** opens a build picker (teepee / log cabin / star / Swedish torch) with wood quantity, ambient + blow wind, per-build audio, and physics VFX
- Sit / sleep / stargaze zones with live weather, autonomous dusk→night sky, haptics, offline cache, fire journal, forest/stream ambience, and quiet moments
- Progress persists in `localStorage` (cuts, stacks, fire build, wood qty, time preference, journal); **Reset** clears session progress

## Develop

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`. Optional: `?time=day|dusk|night`, `?fire=1` (unlock light CTA).

## Deploy

```bash
bash scripts/build-pages.sh
# push main, then orphan-push dist to gh-pages
```

Live: https://tinylama.github.io/campfire-firewood/
