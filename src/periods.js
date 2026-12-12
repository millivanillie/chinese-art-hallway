// periods.js: the list of eras in Chinese art history, described as DATA.
// Order and dates follow EBSCO's "Dynasties in Chinese History", plus Jin,
// the Republic of China and the People's Republic.
// hallway.js reads this list and builds one section of hallway per era,
// in this order. To add an era, add another { ... } entry in the right place.
//
// Colours are hex numbers: 0xRRGGBB (red, green, blue, each 00 to ff).
// Every era needs EVERY field in `look`. Use null for "none".
//
// look fields:
//   sky                 background colour (indoors this is the "ceiling" colour)
//   fogNear, fogFar     fog begins at fogNear units away, fully thick at fogFar
//   path                colour of the road / floor you walk on
//   ground              colour of the land beside the path, or null indoors
//   walls               true = indoor hall, false = outdoors
//   wallColor           colour of the walls, or null outdoors
//   paintingPlacement   'hung' on walls, or 'leaning' in the grass
//   style               (optional) 'siheyuan' = courtyard walls, lanterns and
//                       stone paving, open to the sky (see siheyuan.js)
//                       'siheyuan-simple' = plain wooden walls and posts, no
//                       lanterns or banner, and a plain `path` colour road
//   trees               (optional) trees growing behind the walls, any of
//                       'ginkgo', 'cathaya', 'parashorea' (see trees.js)
//
// Optional, outside `look` (for choosing the art yourself):
//   include   Cleveland accession numbers that MUST appear in this era,
//             e.g. ['1983.2']. They're looked up and put first.
//   exclude   artworks to remove, by accession number OR by title
//             (a title only needs to contain the text, any capitals), e.g. ['Wine Cup (Jue)']
//   requireDescription   true = only show artworks that have a museum description
//   searchText  a phrase to search the museum's records for first, e.g. 'Qin dynasty'
//   searchYears [start, end] to use instead of startYear/endYear for the date search
//   pieces      how many spots this era has (default 5, see hallway.js)
//   anyDepartment true = search every museum department (not just Chinese Art)
//               for pieces whose culture says China. (Not used now: it mostly found Japanese art.)
//   labelled    { years: [start, end], culture: 'word' }: pieces WITH a picture whose
//               museum label (culture) contains that word, from wider years.
//               E.g. pieces dated "1900–1916" but labelled "Republican period".
//   metSearch   true = look for pictures at the Met (Metropolitan Museum) FIRST,
//               before Cleveland. Millie chose this for the two modern eras.
//   copyrightNotice true = the room's LAST spot shows a sign explaining that most art
//               of these years is under copyright, with real works to look up online.

const SECTION_LENGTH = 16; // every era gets 16 units of hallway (16 eras = 256 units)

export const PERIODS = [
  {
    id: 'xia',
    name: 'Xia',
    years: 'c. 2070 to 1600 BCE',
    startYear: -2070,
    endYear: -1600,
    length: SECTION_LENGTH,
    look: {
      sky: 0xcfdce6, fogNear: 20, fogFar: 70,
      path: 0x7a5838,                          // plain brown dirt road
      ground: 0x6c8848,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan-simple',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'shang',
    name: 'Shang',
    years: 'c. 1600 to 1046 BCE',
    startYear: -1600, // negative years = BCE
    endYear: -1046,
    length: SECTION_LENGTH,
    include: ['1983.2'],          // Ceremonial Dagger-Axe with Animal Masks (Ge) 饕餮紋玉戈
    exclude: ['Wine Cup (Jue)'],
    look: {
      sky: 0xc9dbe8, fogNear: 20, fogFar: 70, // hazy bronze-age sky
      path: 0x7a5a3a,                          // plain brown dirt road
      ground: 0x6f8a4a,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan-simple',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'zhou',
    name: 'Zhou',
    years: '1046 to 256 BCE',
    startYear: -1046,
    endYear: -256,
    length: SECTION_LENGTH,
    look: {
      sky: 0xa8cfe8, fogNear: 20, fogFar: 75,
      path: 0x75553a,                          // plain brown dirt road
      ground: 0x6f8f45,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan-simple',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'qin',
    name: 'Qin',
    years: '221 to 206 BCE',
    startYear: -221,
    endYear: -206,
    length: SECTION_LENGTH,
    searchText: 'Qin dynasty',     // Qin lasted only 15 years: first find pieces labelled "Qin dynasty",
    searchYears: [-260, -180],     // then fill gaps with late Warring States / early Han pieces
    look: {
      sky: 0xd9c9a8, fogNear: 20, fogFar: 70,
      path: 0x7d5c3c,                          // plain brown dirt road
      ground: 0x76884a,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan-simple',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'han',
    name: 'Han',
    years: '206 BCE to 220 CE',
    startYear: -206,
    endYear: 220,
    length: SECTION_LENGTH,
    look: {
      sky: 0xdccfb0, fogNear: 20, fogFar: 72,
      path: 0x80603f,                          // plain brown dirt road
      ground: 0x74884a,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan-simple',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'six-dynasties',
    name: 'Three Kingdoms & Six Dynasties',
    years: '220 to 589',
    startYear: 220,
    endYear: 589,
    length: SECTION_LENGTH,
    look: {
      sky: 0xdcd4c0, fogNear: 20, fogFar: 72,
      path: 0x9a9a92,                          // (stone paving is used instead, see style)
      ground: 0x70884c,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'sui',
    name: 'Sui',
    years: '581 to 618',
    startYear: 581,
    endYear: 618,
    length: SECTION_LENGTH,
    requireDescription: true,          // only show pieces that have a museum description
    look: {
      sky: 0xe2d6bc, fogNear: 22, fogFar: 75, // pale, between Han dust and Tang warmth
      path: 0x9a9a92,                          // (stone paving is used instead, see style)
      ground: 0x72884a,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'tang',
    name: 'Tang',
    years: '618 to 906',
    startYear: 618,
    endYear: 906,
    length: SECTION_LENGTH,
    look: {
      sky: 0xe8d8b8, fogNear: 25, fogFar: 80, // warm
      path: 0x9a9a92,                          // (stone paving is used instead, see style)
      ground: 0x6f8a4a,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'five-dynasties',
    name: 'Five Dynasties & Ten Kingdoms',
    years: '907 to 960',
    startYear: 907,
    endYear: 960,
    length: SECTION_LENGTH,
    look: {
      sky: 0xe0d8c4, fogNear: 20, fogFar: 72,
      path: 0x9a9a92,                          // (stone paving is used instead, see style)
      ground: 0x6f8a4a,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'song',
    name: 'Song',
    years: '960 to 1279',
    startYear: 960,
    endYear: 1279,
    length: SECTION_LENGTH,
    look: {
      sky: 0xdcdcd6, fogNear: 10, fogFar: 50, // soft mist, like an ink painting
      path: 0x9a9a92,                          // (stone paving is used instead, see style)
      ground: 0x6f8a5a,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'jin',
    name: 'Jin (Jurchen)',
    years: '1115 to 1234',
    startYear: 1115,
    endYear: 1234,
    length: SECTION_LENGTH,
    pieces: 4,                     // 4, not 5: the exit moon gate takes up the middle of Jin's wall
    look: {
      sky: 0xd6dde3, fogNear: 18, fogFar: 70, // cool northern sky
      path: 0x9a9a92,                          // (stone paving is used instead, see style)
      ground: 0x7a8a50,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'yuan',
    name: 'Yuan',
    years: '1279 to 1368',
    startYear: 1279,
    endYear: 1368,
    length: SECTION_LENGTH,
    look: {
      sky: 0xb8d4ee, fogNear: 25, fogFar: 100, // wide open sky
      path: 0x9a9a92,                          // (stone paving is used instead, see style)
      ground: 0x8a9a55,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'ming',
    name: 'Ming',
    years: '1368 to 1644',
    startYear: 1368,
    endYear: 1644,
    length: SECTION_LENGTH,
    look: {
      sky: 0xf0e2c0, fogNear: 25, fogFar: 80,
      path: 0x9a9a92,                          // (stone paving is used instead, see style)
      ground: 0x6f8a4a,                        // grass behind the courtyard walls
      walls: true, wallColor: null,
      paintingPlacement: 'hung',
      style: 'siheyuan',
      trees: ['ginkgo', 'cathaya', 'parashorea'],
    },
  },
  {
    id: 'qing',
    name: 'Qing',
    years: '1644 to 1912',
    startYear: 1644,
    endYear: 1912,
    length: SECTION_LENGTH * 2,    // a double-length gallery, to fit more art
    pieces: 16,                    // 9 of your 3D models + 7 museum pieces
    look: {
      sky: 0xf3dca0, fogNear: 25, fogFar: 80, // golden, like imperial yellow roof tiles
      path: 0xc9b98f,
      ground: null,
      walls: true, wallColor: 0x8c1c13,        // deep red
      paintingPlacement: 'hung',
    },
  },
  {
    id: 'republic',
    name: 'Republic of China',
    years: '1912 to 1949',
    startYear: 1912,
    endYear: 1949,
    length: SECTION_LENGTH,        // shorter: only pieces with pictures (Millie's choice)
    pieces: 6,                     // up to 5 pictured pieces + the copyright sign
    metSearch: true,               // pictures from the Met first
    labelled: { years: [1895, 1949], culture: 'Republic' }, // pictured pieces labelled "Republican"
    copyrightNotice: true,         // plus a sign about the works we can't show (copyright)
    look: {
      sky: 0xeae6dc, fogNear: 30, fogFar: 90,
      path: 0x6b4a32,                          // dark wooden floor
      ground: null,
      walls: true, wallColor: 0xe8e0cc,        // cream plaster
      paintingPlacement: 'hung',
    },
  },
  {
    id: 'prc',
    name: "People's Republic",
    years: '1949 to present',
    startYear: 1949,
    endYear: new Date().getFullYear(), // always "this year"
    length: SECTION_LENGTH * 0.5,  // a small room: almost nothing after 1949 has a shareable picture
    pieces: 2,                     // 1 pictured piece + the copyright sign
    metSearch: true,               // pictures from the Met first
    labelled: { years: [1900, 2026], culture: 'Modern' },   // pictured pieces labelled "China, Modern"
    copyrightNotice: true,         // plus a sign about the works we can't show (copyright)
    look: {
      sky: 0xf4f4f2, fogNear: 30, fogFar: 90,
      path: 0xd9d6d0,                          // pale gallery floor
      ground: null,
      walls: true, wallColor: 0xffffff,        // clean white gallery
      paintingPlacement: 'hung',
    },
  },
];
