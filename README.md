# Irreal Jaguarundi

Build a city in low orbit. Connect habitats and farms, refine ore into alloy, automate trade and open a star gate. The campaign has 13 objectives followed by ongoing population targets. Sandbox uses a separate save and offers free construction.

## Run locally

Use Node.js 22.12 or newer and a browser with WebGL 2.

```sh
npm ci
npm run dev
```

Run `npm test` for the economy and progression tests. Use `npm run build` and `npm run preview` to play the production build locally.

## Controls

- Choose a design and select a **+**. Use the pin for repeated placement. Swipe the tray on small screens.
- Choose **Highway** (8) and place neighboring tiles alongside housing and workplaces. Intersections form automatically. On a new station a tile at (1, 1) serves both the starting habitat and spaceport.
- Select a habitat or arcology, then **Start bus line** and choose a workplace. Open **Transport network** to prioritize services and find crowded tiles. Each road level adds 12 seats. A fully staffed workplace gains 50% output in addition to the 15% road access bonus.
- Select a module to inspect, rotate, prioritize, upgrade, disable or recycle it. Select a spaceport to set an automatic trade.
- Drag to pan, right-drag to orbit and scroll to zoom. On touchscreens use two fingers to twist, tilt or pinch.
- Use WASD to pan, Q/E to orbit, F to frame, R to rotate, Space to pause, Esc to cancel and H for photo mode.
- The camera button starts a flyover. Drag to take control, save a PNG without the interface, or visit Meridian to explore a second city. Your station pauses during a visit. Exit to restore your original view.
- Turn on sound for a synthesized ambient score and interface cues.
- Settings includes a flight manual, graphics presets and JSON import/export. Saves are local to the current browser and origin. Export before switching devices or moving to a different domain.

## GitHub Pages

In the repository's **Settings → Pages**, select **GitHub Actions** as the source. The Pages workflow builds and deploys `dist/` on pushes to `main` or manual dispatch. The build uses relative asset URLs for project sites. No backend, remote fonts, accounts or API keys are required.

## Assets

Station geometry, materials and animation are generated in the browser. A camera-driven sky shader renders the planet, rings, moon, aurora and stars using original surface and dust textures. Sound effects use Web Audio. Three.js, Lucide and Inter are bundled locally with their [license notices](public/third-party.txt).
