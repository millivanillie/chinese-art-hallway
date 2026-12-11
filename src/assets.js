// assets.js: decides where the big 3D files (.glb) are downloaded from.
//
// On your computer (npm run dev), they come from the public/ folder as usual.
// On the live website (Netlify), they're too big to upload with the site
// (about 1 GB), so they load straight from your GitHub repository instead.
// GitHub allows other websites to fetch these files, so this just works.
//
// How: every three.js loader that isn't given its own "loading manager" uses
// THREE.DefaultLoadingManager. setURLModifier lets us rewrite each address
// just before it's fetched. Nothing else in the code needs to change:
// '/models/1977.7.glb' still works everywhere.
//
// This file must be imported FIRST in main.js, before anything starts loading.
import * as THREE from 'three';

const GITHUB_FILES = 'https://raw.githubusercontent.com/millivanillie/chinese-art-hallway/main/public';
const BIG_FOLDERS = ['/models/', '/water/', '/trees/'];

// import.meta.env.DEV is true while running npm run dev, false on the live site.
if (!import.meta.env.DEV) {
  THREE.DefaultLoadingManager.setURLModifier((url) =>
    BIG_FOLDERS.some((folder) => url.startsWith(folder)) ? GITHUB_FILES + url : url
  );
}
