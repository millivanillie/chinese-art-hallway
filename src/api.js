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
  // anyDepartment: modern Chinese art is often filed under other departments
  // (Modern Art, Photography, Prints...), so search them all for "China" instead.
  const { anyDepartment, ...filters } = extra;
  const where = anyDepartment ? { q: 'China' } : { department: 'Chinese Art' };
  const params = new URLSearchParams({
    ...where,
    created_after: startYear, // negative years = BCE, just like in periods.js
    created_before: endYear,
    has_image: 1,
    limit,
    ...filters, // "spread" any extra filters into this object
  });
  const response = await fetch(`${CMA_API}?${params}`);
  if (!response.ok) throw new Error(`Cleveland search failed: ${response.status}`);
  const data = await response.json();
  const records = data.data ?? [];
  // A word search is loose, so for anyDepartment keep only pieces whose
  // culture actually says China or Chinese.
  return anyDepartment
    ? records.filter((r) => /\bChin(a|ese)\b/i.test((r.culture ?? []).join(' ')))
    : records;
}

export async function fetchClevelandArtworks(startYear, endYear, max, requireDescription = false, anyDepartment = false) {
  // If many results will be thrown away (no description, or not Chinese),
  // ask for a bigger batch (6 times as many) to pick from.
  const batch = requireDescription || anyDepartment ? max * 6 : max;

  // PAINTINGS FIRST: ask for paintings, then for anything to fill the gaps.
  const paintings = await searchCleveland(startYear, endYear, batch, { type: 'Painting', anyDepartment });
  const enough = anyDepartment ? max : batch; // (descriptions are checked later, so keep the old rule there)
  const others = paintings.length >= enough ? [] : await searchCleveland(startYear, endYear, batch, { anyDepartment });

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

// ---------- Pieces by LABEL (for eras whose pieces are dated loosely) ----------
// Some pieces have loose dates like "1900–1916" but the museum LABELS them
// "Republican period" in their culture. This finds pictured pieces from wider
// years and keeps those whose culture contains a word, e.g. 'Republic'.
async function fetchClevelandByLabel({ years: [start, end], culture }, max) {
  const params = new URLSearchParams({
    department: 'Chinese Art', created_after: start, created_before: end, has_image: 1, limit: 100,
  });
  const response = await fetch(`${CMA_API}?${params}`);
  if (!response.ok) throw new Error(`Cleveland label search failed: ${response.status}`);
  const data = await response.json();
  const word = new RegExp(`\\b${culture}`, 'i'); // 'Republic' also matches 'Republican'
  const records = (data.data ?? [])
    .filter((a) => a.images?.web?.url)
    .filter((a) => word.test((a.culture ?? []).join(' ')));
  return tidyUp(records).slice(0, max).map(toArtwork);
}

// ---------- Copyright notice (for the modern rooms) ----------
// Modern works are under copyright, so museums share their facts but NOT
// their pictures. Instead of empty spots, each modern room gets ONE notice
// on the wall (Millie's choice): why the walls are bare, plus a list of real
// works from those years that you can look up on the museum's website.
// `notice: true` tells hallway.js to draw it as a sign instead of loading a picture.
async function fetchCopyrightNotice(period) {
  const params = new URLSearchParams({
    department: 'Chinese Art', created_after: period.startYear, created_before: period.endYear, limit: 100,
  });
  let works = [];
  try {
    const response = await fetch(`${CMA_API}?${params}`);
    if (response.ok) {
      const chinese = /China|Chinese|Taiwan/i;
      const records = ((await response.json()).data ?? [])
        .filter((a) => !a.images?.web?.url) // only the ones we CAN'T show
        .filter((a) => chinese.test(`${(a.culture ?? []).join(' ')} ${a.creators?.[0]?.description ?? ''}`));
      works = tidyUp(records, 1).slice(0, 6); // one per artist, 6 at most
    }
  } catch (error) {
    console.warn('Could not list copyrighted works', error); // the notice still works without a list
  }
  // "Fu Baoshi (Chinese, 1904–1965)" -> "Fu Baoshi": keep the part before the bracket.
  const artistName = (a) => (a.creators?.[0]?.description ?? 'Unknown artist').split(' (')[0];
  return {
    notice: true,
    accession: `notice-${period.id}`,
    title: 'More art from these years',
    artist: 'Not shown here because of copyright',
    date: period.years,
    technique: '',
    period: '',
    location: '',
    description:
      'Most art made in these years is still protected by copyright, so museums cannot share ' +
      'pictures of it for websites like this one. You can still see it on the museums\' own ' +
      'websites (clevelandart.org and metmuseum.org), or in person at the museums.' +
      (works.length ? ' Some works to look up: ' +
        works.map((a) => `${a.title} by ${artistName(a)} (${a.creation_date}), clevelandart.org/art/${a.accession_number}`).join('; ') + '.' : ''),
    works: works.map((a) => ({ title: a.title, artist: artistName(a), date: a.creation_date, accession: a.accession_number })),
    didYouKnow: '',
    imageUrl: null,
    directUrl: null,
    pageUrl: 'https://www.clevelandart.org/art/collection/search',
    sketchfabUrl: null,
    museum: '',
  };
}

// Museums list sets AND their parts (2023.162 a couplet, 2023.162.1 its left
// scroll). tidyUp keeps one of each: no parts whose set is already listed,
// no lettered parts (.a, .b), no repeated titles, and at most `perArtist`
// pieces by the same named artist, so the room has variety.
function tidyUp(records, perArtist = Infinity) {
  const accessions = new Set(records.map((a) => a.accession_number));
  const titles = new Set();
  const byArtist = {};
  return records.filter((a) => {
    const acc = a.accession_number ?? '';
    const parent = acc.split('.').slice(0, -1).join('.');
    if (/\.[a-z]$/i.test(acc) || (acc.split('.').length > 2 && accessions.has(parent))) return false;
    if (titles.has(a.title)) return false;
    titles.add(a.title);
    const artist = a.creators?.[0]?.description;
    if (artist) {
      byArtist[artist] = (byArtist[artist] ?? 0) + 1;
      if (byArtist[artist] > perArtist) return false;
    }
    return true;
  });
}

// ---------- The Met (only for eras with `metSearch`) ----------
// The Metropolitan Museum's API works in two steps:
//   1. /search answers with a list of ID numbers only,
//   2. /objects/{id} answers with ONE object's details.
// So we ask for the list, then look up the objects a few at a time.
// The Met only shares pictures of PUBLIC DOMAIN works (isPublicDomain),
// so most works after about 1930 come back with no picture: we skip those.
const MET_API = '/met-api/public/collection/v1/';
function viaMetProxy(url) {
  return url.replace('https://images.metmuseum.org', '/met-images');
}

async function fetchMetArtworks(start, end, max) {
  const params = new URLSearchParams({
    q: 'China', departmentId: 6, // 6 = the Met's Asian Art department
    dateBegin: start, dateEnd: end, hasImages: true,
  });
  const response = await fetch(`${MET_API}search?${params}`);
  if (!response.ok) throw new Error(`Met search failed: ${response.status}`);
  const ids = ((await response.json()).objectIDs ?? []).slice(0, 80); // look at 80 at most

  const found = [];
  const seenTitles = new Set();
  // 6 at a time: Promise.all waits for a small group to finish together.
  for (let i = 0; i < ids.length && found.length < max; i += 6) {
    const group = await Promise.all(ids.slice(i, i + 6).map(async (id) => {
      const r = await fetch(`${MET_API}objects/${id}`);
      return r.ok ? r.json() : null;
    }));
    for (const o of group) {
      if (!o || !o.isPublicDomain || !o.primaryImageSmall) continue; // no picture allowed
      if (!/China|Chinese/i.test(`${o.culture} ${o.country} ${o.artistNationality}`)) continue;
      if (o.objectEndDate < start || o.objectBeginDate > end) continue; // double-check the years
      if (seenTitles.has(o.title)) continue;
      seenTitles.add(o.title);
      found.push(metToArtwork(o));
    }
  }
  console.log(`Met: ${ids.length} matches, ${found.length} with a public picture`);
  return found.slice(0, max);
}

// Turn one Met object into the same simple shape as a Cleveland one.
function metToArtwork(o) {
  return {
    accession: o.accessionNumber,
    title: o.title,
    artist: o.artistDisplayName || 'Unknown artist',
    date: o.objectDate,
    technique: o.medium || '',
    period: o.period || o.dynasty || '',
    location: [o.city, o.state, o.country].filter(Boolean).join(', ') || o.culture || '',
    // The Met's API has no description text, so we say where it's from instead.
    description: `From The Metropolitan Museum of Art. ${o.creditLine ?? ''}`.trim(),
    didYouKnow: '',
    imageUrl: viaMetProxy(o.primaryImageSmall),
    directUrl: o.primaryImageSmall,
    pageUrl: o.objectURL,
    sketchfabUrl: null,
    museum: 'The Metropolitan Museum of Art',
  };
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
  max = period.pieces ?? max; // an era can ask for more pieces (periods.js)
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
  // A room with a copyright notice keeps its LAST spot free for the notice.
  const notice = period.copyrightNotice;
  if (notice) max -= 1;
  let result = period.searchText ? await fetchClevelandByText(period.searchText, max) : [];

  //    Modern eras (Millie's choice): pictures from the Met first, then
  //    Cleveland pieces labelled with the era, then (below) the copyright notice.
  //    addNew() adds pieces we don't have yet, up to `max`.
  const addNew = (more) => {
    const have = new Set(result.map((art) => art.accession));
    result = [...result, ...more.filter((art) => !have.has(art.accession))].slice(0, max);
  };
  const safely = async (what, job) => { // one museum failing shouldn't empty the room
    try { addNew(await job()); } catch (error) { console.warn(`${period.name}: ${what} failed`, error); }
  };
  if (period.metSearch && result.length < max) {
    await safely('Met search', () => fetchMetArtworks(period.startYear, period.endYear, max));
  }
  if (period.labelled && result.length < max) {
    await safely('label search', () => fetchClevelandByLabel(period.labelled, max - result.length));
  }

  //    Then fill any empty spots with a date search. `searchYears` (if given)
  //    widens the dates, e.g. [-260, -180] for the very short Qin era.
  if (result.length < max) {
    const [start, end] = period.searchYears ?? [period.startYear, period.endYear];
    addNew(await fetchClevelandArtworks(start, end, max, period.requireDescription, period.anyDepartment));
  }

  // The notice goes LAST, so it hangs at the far end of the room.
  if (notice) result.push(await fetchCopyrightNotice(period));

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
  return list.slice(0, period.pieces ?? max);
}
