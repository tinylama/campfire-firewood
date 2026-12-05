# Campfire — Firewood (Stage 1)

Faithful recreation of [screen.toys/firewood](https://screen.toys/firewood/) for Project Campfire.

## Scope

- Exact reference visuals/interaction (scanned stump, axe, wood, gobo, audio, split pipeline)
- Loading + hint UI
- **No** bottom App Store / credit overlays
- Clock-driven day → dusk → night from the viewer’s local time
- Camera headlamp at night
- No campfire-creation (stage 2)

## Develop

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`. Optional lighting overrides: `?time=day|dusk|night`.
