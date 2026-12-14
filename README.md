# Chinese Art History Hallway

**Visit it: [chinese-art-hallway.netlify.app](https://chinese-art-hallway.netlify.app/)**

A 3D hallway you walk through in your browser, from the Xia dynasty to the People's Republic. Each era has its own section with real artworks from museum collections. Some pieces are 3D models you can pick up and turn around. A Spotify player plays instrumental Chinese music while you walk.

Built with [three.js](https://threejs.org) and [Vite](https://vite.dev).

## Controls

| Key | Action |
| --- | --- |
| Click | Start |
| W A S D | Walk |
| Click and drag | Look around |
| ← → or the timeline | Jump between dynasties |
| F | Inspect a 3D model (drag to turn, scroll to zoom) |
| E | Open the artwork's museum page |
| M / N | Play or pause the music / next track |

Look at an artwork to see its title, artist, date and description.

## The eras

Xia · Shang · Zhou · Qin · Han · Three Kingdoms & Six Dynasties · Sui · Tang · Five Dynasties & Ten Kingdoms · Song · Jin (Jurchen) · Yuan · Ming · Qing · Republic of China · People's Republic

## Where the art comes from

- **[Cleveland Museum of Art Open Access](https://openaccess-api.clevelandart.org)**: artworks for most eras, and the museum's 3D scans.
- **[The Metropolitan Museum of Art Collection API](https://metmuseum.github.io)**: artworks for the Republic of China and People's Republic rooms.

Artworks are fetched live from the museums each time the page loads.

## Running it on your computer

You need [Node.js](https://nodejs.org) (version 20 or newer).

```
npm install
npm run dev
```

Then open the `http://localhost:5173` link it prints.

### Spotify keys (optional)

The music player needs a Spotify app. Without one, the hallway still works, and the player just says the music is unavailable.

1. Create an app at the [Spotify developer dashboard](https://developer.spotify.com/dashboard).
2. Make a file called `.env.local` in the project folder:
   ```
   SPOTIFY_CLIENT_ID=your client id
   SPOTIFY_CLIENT_SECRET=your client secret
   ```
3. Restart `npm run dev`.

`.env.local` is never uploaded to GitHub. The keys stay on the server, and the browser only ever receives a temporary token (see `vite.config.js`).

To play one album instead of a shuffled mix, paste a Spotify album link into `ALBUM` at the top of `src/music.js`.

## How it works online

The live site runs on [Netlify](https://www.netlify.com), set up in `netlify.toml`:

- **Museum requests:** the museums don't let browsers fetch from them directly, so Netlify fetches for the page. Vite does the same job locally.
- **Spotify token:** `netlify/functions/spotify-token.mjs` swaps the keys for a token. The keys are stored in Netlify's environment variables.
- **3D models:** the `.glb` files in `public/models`, `public/water` and `public/trees` load straight from this GitHub repository, so the site itself stays small (see `src/assets.js`).

## Project layout

| Path | What's in it |
| --- | --- |
| `src/main.js` | Starts everything: scene, controls, info panel, inspect mode |
| `src/periods.js` | The eras: names, dates, and which artworks to include |
| `src/api.js` | Fetches artworks from the museums |
| `src/models.js` | The list of 3D models and which artwork each replaces |
| `src/hallway.js`, `garden.js`, `siheyuan.js`, `gates.js`, `early.js`, `doors.js` | The buildings, garden and courtyards |
| `src/environment.js`, `trees.js` | Sky, light, shadows, wind and trees |
| `src/music.js`, `spotify.js` | The music player |
| `public/` | 3D models (`.glb`) |

## Credits

- Stone lion: 3D scan by fosafosa on [Sketchfab](https://sketchfab.com).
- Banyan tree: ["Big banyan tree 3d model free"](https://sketchfab.com/3d-models/big-banyan-tree-3d-model-free-730023dc312a45668e0734bf6c66c265) by [iGauravRajput](https://sketchfab.com/iGauravRajput), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Simplified and compressed for the web.
- Commode table: ["Chinese Commode"](https://sketchfab.com/3d-models/chinese-commode-81ce733563444b2d851524ca94a30e7a) by [Console Art Cybernetic](https://sketchfab.com/cacybernetic), used under the [Sketchfab Free Standard license](https://sketchfab.com/licenses).
- Museum images, data and 3D scans: Cleveland Museum of Art and The Metropolitan Museum of Art open-access collections.
- Music: [*Wai Sum Selected Hits*](https://open.spotify.com/album/5cHmlBt7YeRbqOutfVFHrG) by [Wai Sum](https://open.spotify.com/artist/0JBwPOS6jQI7jWYK9trCL5) (2011), streamed from Spotify.
