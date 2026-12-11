// music.js: a small Spotify player in the top-right corner that plays
// instrumental Chinese music while you walk.
//
// How it works:
//  1. spotify.js searches Spotify for tracks (using your keys from .env.local).
//  2. Spotify's "embed" player (the same box you see on websites that share
//     songs) plays them. We load Spotify's iFrame API script, which lets our
//     code control that player: load a track, play, pause.
//  3. When a track ends, we load the next one. M = play/pause, N = next track.
//
// If you're logged in to Spotify in this browser, full songs play.
// If not, Spotify plays 30-second previews.

import { searchChineseInstrumental, getAlbumTracks } from './spotify.js';

// ---------- CHOOSE THE MUSIC ----------
// To play ONE album: in Spotify, open the album, click ··· > Share >
// Copy link to album, and paste the link between the quotes below.
// It plays in order from track 1, then starts again from the top.
// Leave it empty ('') to play a shuffled mix from Spotify searches instead.
const ALBUM = 'https://open.spotify.com/album/5cHmlBt7YeRbqOutfVFHrG?highlight=spotify:track:3CniSPQIQdTks5wcsFPLwQ';

const box = document.getElementById('music');
const status = document.getElementById('music-status');

let tracks = [];       // the tracks to play (album or search results)
let current = 0;       // which track is playing
let controller = null; // Spotify's player, once it's ready
let advancing = false; // stops us skipping two tracks at once

// Shuffle a list in place (Fisher-Yates), so the order is different each visit.
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function showTrack() {
  const track = tracks[current];
  status.textContent = `${track.title} · ${track.artist}`;
  status.title = status.textContent; // hover to see the full name if it's cut off
}

function nextTrack(autoplay = true) {
  if (!controller || tracks.length === 0) return;
  current = (current + 1) % tracks.length; // % wraps back to the first track at the end
  controller.loadUri(tracks[current].uri);
  if (autoplay) controller.play();
  showTrack();
}

// Spotify's script calls this function by name once it has loaded.
// It must be set BEFORE the script is added to the page.
function whenSpotifyScriptLoads() {
  return new Promise((resolve) => {
    window.onSpotifyIframeApiReady = resolve;
    const script = document.createElement('script');
    script.src = 'https://open.spotify.com/embed/iframe-api/v1';
    script.async = true;
    document.head.appendChild(script);
  });
}

export async function setupMusic() {
  try {
    // Ask Spotify for tracks and load its player script at the same time.
    // Promise.all waits for both IOUs.
    const [found, IFrameAPI] = await Promise.all([
      ALBUM ? getAlbumTracks(ALBUM) : searchChineseInstrumental(),
      whenSpotifyScriptLoads(),
    ]);
    if (found.length === 0) {
      status.textContent = 'No tracks found';
      return;
    }
    // An album plays in its own order; the search mix is shuffled.
    tracks = ALBUM ? found : shuffle(found);

    // createController swaps the empty #music-player div for Spotify's player.
    const options = { uri: tracks[0].uri, width: '100%', height: 80 };
    IFrameAPI.createController(document.getElementById('music-player'), options, (c) => {
      controller = c;
      showTrack();

      // Spotify reports the playback position every so often (in milliseconds).
      // When we're within a second of the end, move on to the next track.
      controller.addListener('playback_update', (e) => {
        const { position, duration } = e.data;
        if (duration > 0 && position >= duration - 1000) {
          if (!advancing) {
            advancing = true;
            nextTrack();
          }
        } else if (position < duration - 1000) {
          advancing = false; // the new track has started, so allow skipping again
        }
      });
    });
  } catch (error) {
    // Most likely: the keys in .env.local are missing or wrong.
    console.error('Music could not load', error);
    status.textContent = `Music unavailable: ${error.message}`;
  }
}

// Keyboard shortcuts, so you don't have to press Esc to reach the player.
window.addEventListener('keydown', (e) => {
  if (!controller) return;
  if (e.code === 'KeyM') controller.togglePlay();
  if (e.code === 'KeyN') nextTrack();
});

// The − button folds the player away to just the track name.
document.getElementById('music-toggle').addEventListener('click', () => {
  const folded = box.classList.toggle('folded'); // toggle returns true if now folded
  document.getElementById('music-toggle').textContent = folded ? '+' : '−';
});
