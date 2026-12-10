// spotify.js: asks Spotify for music. Your keys live in .env.local, and the
// Vite server swaps them for a temporary token at /spotify-token (see vite.config.js),
// so nothing secret is ever in this file or in the browser.

const SPOTIFY_API = 'https://api.spotify.com/v1';

// Get a token from our own server. Spotify allows browsers to call its API
// directly once they have a token, so no proxy is needed after this.
async function getToken() {
  const response = await fetch('/spotify-token');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data.token;
}

// Call any Spotify endpoint, e.g. spotifyGet('/search', { q: 'guzheng', type: 'playlist' }).
export async function spotifyGet(path, params = {}) {
  const token = await getToken();
  const query = new URLSearchParams(params);
  const response = await fetch(`${SPOTIFY_API}${path}?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`Spotify said ${response.status}`);
  return response.json();
}

// Spotify gives at most 10 results per search, so we run one search per
// instrument and combine them. Add or remove searches here to change the mix.
const SEARCHES = [
  'guzheng instrumental',
  'erhu instrumental',
  'pipa instrumental',
  'guqin',
  'dizi chinese flute',
];

// Search for instrumental Chinese music. Returns a simple list of tracks.
export async function searchChineseInstrumental() {
  // Run all the searches at the same time and wait for all of them.
  const results = await Promise.all(
    SEARCHES.map((q) => spotifyGet('/search', { q, type: 'track', limit: 10 }))
  );
  const tracks = new Map(); // keyed by uri, so a track found twice only appears once
  for (const data of results) {
    for (const track of data.tracks.items) {
      tracks.set(track.uri, {
        title: track.name,
        artist: track.artists.map((a) => a.name).join(', '),
        album: track.album.name,
        spotifyUrl: track.external_urls.spotify,
        uri: track.uri,
      });
    }
  }
  return [...tracks.values()];
}
