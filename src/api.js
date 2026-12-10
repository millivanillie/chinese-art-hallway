// api.js: asks the Cleveland Museum of Art for Chinese artwork from a range of years.
// Each artwork is turned into this simple shape, which the rest of the code uses:
//   { title, artist, date, technique, description, imageUrl, directUrl,
//     pageUrl, sketchfabUrl, museum }
//
// Key ideas:
//  - fetch(url) asks a server for data over the internet. It takes time,
//    so it returns a "Promise": an IOU that says "the answer will come later".
//  - `await` pauses THIS function until the IOU is paid, without freezing
//    the rest of the page. A function that uses await must be marked `async`.

// This address starts with /cma-api instead of https://...
// so it goes to OUR Vite server, which forwards it (see vite.config.js).
const CMA_API = '/cma-api/api/artworks/';

// Image links point straight at the museum's server. We rewrite them to go
// through the proxy too, because three.js textures follow CORS rules.
function viaProxy(url) {
  return url.replace('https://openaccess-cdn.clevelandart.org', '/cma-images');
}

// Some museum descriptions contain HTML tags like <p> or <em>. This removes them
// so we can show plain text.
function stripTags(text) {
  return (text ?? '').replace(/<[^>]*>/g, '').trim();
}

// ---------- Cleveland Museum of Art ----------
// One request returns everything we need: title, artist, date, image, description.
// URLSearchParams builds the "?a=1&b=2" part of a URL for us, safely.
async function searchCleveland(startYear, endYear, limit, extra = {}) {
  const params = new URLSearchParams({
    department: 'Chinese Art',
    created_after: startYear, // negative years = BCE, just like in periods.js
    created_before: endYear,
    has_image: 1,
    limit,
    ...extra, // "spread" any extra filters into this object
  });
  const response = await fetch(`${CMA_API}?${params}`);
  if (!response.ok) throw new Error(`Cleveland search failed: ${response.status}`);
  const data = await response.json();
  return data.data ?? [];
}

export async function fetchClevelandArtworks(startYear, endYear, max, requireDescription = false) {
  // If we need pieces WITH a description, many results will be thrown away,
  // so ask for a bigger batch (6 times as many) to pick from.
  const batch = requireDescription ? max * 6 : max;

  // PAINTINGS FIRST: ask for paintings, then for anything to fill the gaps.
  const paintings = await searchCleveland(startYear, endYear, batch, { type: 'Painting' });
  const others = paintings.length >= batch ? [] : await searchCleveland(startYear, endYear, batch);

  // Remove duplicates: paintings also appear in the "anything" search.
  // A Set remembers which ids we've already seen.
  const seen = new Set();
  const unique = [...paintings, ...others].filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });

  return unique
    .filter((a) => a.images?.web?.url) // keep only pieces with a picture
    .filter((a) => !requireDescription || stripTags(a.description) !== '') // and a description, if asked
    .slice(0, max)
    .map(toArtwork);
}

// ---------- Search by words (for very short eras) ----------
// Some eras are so short that almost nothing was made exactly inside their
// dates. Instead, this asks the museum for records that MENTION a phrase,
// like 'Qin dynasty' (q = "query", a keyword search), with no date filter.
// The museum's search is loose (it might also match "Qing dynasty"), so we
// double-check the phrase ourselves in each record's culture and date text.
export async function fetchClevelandByText(text, max) {
  const params = new URLSearchParams({
    department: 'Chinese Art',
    q: text,
    has_image: 1,
    limit: max * 6, // extra, because some will fail the double-check
  });
  const response = await fetch(`${CMA_API}?${params}`);
  if (!response.ok) throw new Error(`Cleveland text search failed: ${response.status}`);
  const data = await response.json();

  // \b means "word edge", so /\bQin dynasty\b/ matches "Qin dynasty" but not "Qing dynasty".
  // The "i" at the end means capitals don't matter.
  const exact = new RegExp(`\\b${text}\\b`, 'i');
  return (data.data ?? [])
    .filter((a) => a.images?.web?.url)
    .filter((a) => exact.test(`${a.culture ?? ''} ${a.creation_date ?? ''}`))
    .slice(0, max)
    .map(toArtwork);
}

// Cleveland's `culture` is a list of text like
//   ['China, Jiangxi province, Jingdezhen, Yuan dynasty (1271–1368)']
// These two helpers split it at the commas into the PLACE parts and the
// DYNASTY part, so the info panel can show them on separate lines.
const TIME_WORDS = /dynasty|period|reign|kingdoms/i; // parts that are times, not places
function cultureParts(culture) {
  return (culture ?? []).join(', ').split(',').map((part) => part.trim()).filter(Boolean);
}
function dynastyOf(culture) {
  return cultureParts(culture).filter((part) => TIME_WORDS.test(part)).join(', ');
}
function placeOf(culture) {
  return cultureParts(culture).filter((part) => !TIME_WORDS.test(part)).join(', ');
}

// Turn one Cleveland record into our simple artwork shape.
// (A separate function so fetchArtworkByAccession can reuse it.)
function toArtwork(a) {
  const image = a.images?.web?.url ?? null;
  return {
    accession: a.accession_number, // Cleveland's ID, e.g. '1916.1985'; used to match 3D models
    title: a.title,
    artist: a.creators?.[0]?.description || 'Unknown artist',
    date: a.creation_date,
    technique: a.technique || '',          // the material, e.g. 'bronze' or 'porcelain'
    period: dynastyOf(a.culture),          // e.g. 'Yuan dynasty (1271–1368)'
    location: a.find_spot || placeOf(a.culture), // where it was found or made
    description: stripTags(a.description),
    didYouKnow: stripTags(a.did_you_know), // the museum's short "fun fact", often empty
    imageUrl: image ? viaProxy(image) : null,
    directUrl: image, // backup: the museum's own link
    pageUrl: a.url || `https://www.clevelandart.org/art/${a.accession_number}`,
    sketchfabUrl: a.sketchfab_url || null, // set if this piece has a 3D model
    museum: 'Cleveland Museum of Art',
  };
}

// Look up ONE artwork by its accession number, e.g. '1916.1985'.
export async function fetchArtworkByAccession(accession) {
  const response = await fetch(`${CMA_API}${accession}`);
  if (!response.ok) throw new Error(`Cleveland lookup failed for ${accession}: ${response.status}`);
  const data = await response.json();
  return toArtwork(data.data);
}

// A helper that returns a Promise which finishes after `ms` milliseconds.
// `await wait(300)` = "pause here for 0.3 seconds".
export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------- Cache ----------
// localStorage is a small storage box built into the browser. It keeps
// text under a "key" (like a label on a drawer), even after reloading the page.
// It only stores TEXT, so we turn our lists into text with JSON.stringify,
// and back into lists with JSON.parse.
const CACHE_VERSION = 7; // bump this number to throw away all old saved results
const CACHE_DAYS = 7;    // saved results older than this get fetched fresh

function readCache(key) {
  const saved = localStorage.getItem(key);
  if (!saved) return null;
  const { savedAt, artworks } = JSON.parse(saved);
  const ageInDays = (Date.now() - savedAt) / (1000 * 60 * 60 * 24);
  return ageInDays < CACHE_DAYS ? artworks : null; // too old? pretend it's not there
}

function writeCache(key, artworks) {
  localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), artworks }));
}

// ---------- Get one era's artwork (with caching) ----------
export async function fetchArtworksForPeriod(period, max = 5) {
  // 1. Check the cache first. If we have recent results, use them: no requests sent!
  const cacheKey = `art-v${CACHE_VERSION}-${period.id}-${max}`;
  const cached = readCache(cacheKey);
  if (cached) {
    console.log(`${period.name}: using saved results`);
    return cached;
  }

  // 2. Otherwise ask the museum. If it fails, the error goes up to main.js,
  //    which catches it and logs it, so one bad era doesn't stop the others.
  //    If the era has a `searchText`, look for pieces labelled with it first.
  let result = period.searchText ? await fetchClevelandByText(period.searchText, max) : [];

  //    Then fill any empty spots with a date search. `searchYears` (if given)
  //    widens the dates, e.g. [-260, -180] for the very short Qin era.
  if (result.length < max) {
    const [start, end] = period.searchYears ?? [period.startYear, period.endYear];
    const more = await fetchClevelandArtworks(start, end, max, period.requireDescription);
    const have = new Set(result.map((art) => art.accession));
    result = [...result, ...more.filter((art) => !have.has(art.accession))].slice(0, max);
  }

  // 3. Save for next time, but only if we actually got something.
  if (result.length > 0) writeCache(cacheKey, result);
  return result;
}

// ---------- Your own choices: include / exclude ----------
// Applies an era's optional `include` and `exclude` lists (see periods.js)
// to the artworks the museum search found.
export async function applyCuration(period, artworks, max) {
  const exclude = (period.exclude ?? []).map((text) => text.toLowerCase());
  const include = period.include ?? [];

  // An artwork is excluded if its accession number matches exactly,
  // or its title contains one of the exclude texts (ignoring capitals).
  const isExcluded = (art) =>
    exclude.some((text) => art.accession?.toLowerCase() === text ||
                           art.title?.toLowerCase().includes(text));

  let list = artworks.filter((art) => !isExcluded(art));

  // Look up each included piece (if it isn't already there) and put it first.
  for (const accession of include) {
    if (list.some((art) => art.accession === accession)) continue;
    try {
      list.unshift(await fetchArtworkByAccession(accession));
    } catch (error) {
      console.error('Could not look up included artwork', accession, error);
    }
  }
  return list.slice(0, max);
}
