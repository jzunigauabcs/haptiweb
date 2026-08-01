# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What HaptiWeb Is

HaptiWeb is a web accessibility and haptic feedback framework/library. It converts visual DOM elements and user interactions (clicks, scrolls, form validations, long presses) into tactile vibration patterns on supported devices, targeting primarily visually impaired users who benefit from non-auditory physical feedback.

The primary browser API is `Navigator.vibrate()`. Native bridges may supplement this for iOS/Android where needed.

## Architecture

The codebase maintains a strict separation across three concerns:

1. **Accessibility logic** — DOM navigation, ARIA state monitoring, focus/blur, and UI state changes that warrant haptic feedback.
2. **Event listeners** — attaching vibration triggers to JS events (click, scroll, input validation, long press) or declarative HTML attributes (`data-haptic`).
3. **Pattern control** — configuring vibration waveforms, timings, and intensities. Patterns are described as `[duration, pause, duration, ...]` arrays passed to `Navigator.vibrate()`.

Do not mix these layers. Accessibility logic should not know about waveform formats; pattern control should not attach DOM listeners.
use context7

## Progressive Enhancement

HaptiWeb must degrade gracefully where haptics are unavailable:

- Desktop browsers (no vibration API)
- iOS Safari (vibration API unsupported)
- Devices/users with vibration disabled at OS level

Always check `'vibrate' in navigator` before any vibration call. Never throw or warn when haptics are unavailable — silently no-op.

## Declarative API

HTML attributes like `data-haptic` are first-class citizens alongside the JS API. Any new interaction trigger should support both a programmatic API and an equivalent declarative attribute form.

## Workspace

Scaffolded with `create-vite` (`react-ts` template) plus `vite-plugin-pwa`. Stack: React 19, TypeScript, Vite 8.

- `npm run dev` — dev server (PWA service worker also active in dev via `devOptions.enabled: true` in `vite.config.ts`)
- `npm run build` — typecheck (`tsc -b`) + production build; also generates `sw.js` / `manifest.webmanifest` into `dist/`
- `npm run preview` — serve the production build locally
- `npm run lint` — oxlint

### Key files

- `vite.config.ts` — `VitePWA` config: manifest (name, icons, theme color), `registerType: 'autoUpdate'`, dev service worker enabled.
- `src/ReloadPrompt.tsx` — minimal toast wired to `virtual:pwa-register/react`; shows "offline ready" / "new content, click reload" states. Mounted in `App.tsx`.
- `tsconfig.app.json` — `types` includes `vite-plugin-pwa/client` so the `virtual:pwa-register/*` module resolves.
- `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/maskable-icon-512x512.png` — placeholder solid-color PNG icons (brand purple `#7e14ff`); replace with real artwork before shipping.

### Notes

- This app shell (React components, `ReloadPrompt`, PWA registration) is separate from the HaptiWeb library's three-layer architecture described above — don't conflate app-shell/PWA code with the accessibility/event-listener/pattern-control layers when the library code is added under `src/`.
- `npm audit` reports high-severity issues transitively under `vite-plugin-pwa` → `workbox-build` (dev-only build tooling, not shipped to the browser). Fixing requires `vite-plugin-pwa@1.2.0` (a downgrade/breaking change per npm's resolver); left as-is intentionally.
