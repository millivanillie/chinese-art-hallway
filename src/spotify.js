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
  const query = new URLSearchParams(params).toString();
  const url = query ? `${SPOTIFY_API}${path}?${query}` : `${SPOTIFY_API}${path}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`Spotify said ${response.status}`);
  return response.json();
}

// Get every track on one album, in order. `link` can be a whole Spotify album
// link (https://open.spotify.com/album/2mA8KhAEY17NWwe92nWd3n?si=...) or just the ID.
export async function getAlbumTracks(link) {
  // The ID is the part after "album/" and before any "?". If there's no
  // "album/", assume we were given the ID itself.
  const id = link.includes('album/') ? link.split('album/')[1].split('?')[0] : link.trim();
  const album = await spotifyGet(`/albums/${id}`);
  const items = [...album.tracks.items];
  // Spotify sends 50 tracks at a time; `next` is the address of the next 50, if any.
  let next = album.tracks.next;
  while (next) {
    const page = await spotifyGet(next.replace(SPOTIFY_API, ''));
    items.push(...page.items);
    next = page.next;
  }
  return items.map((track) => ({
    title: track.name,
    artist: track.artists.map((a) => a.name).join(', '),
    album: album.name,
    spotifyUrl: track.external_urls.spotify,
    uri: track.uri,
  }));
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
