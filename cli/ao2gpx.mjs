import { atlasObscura } from 'atlas-obscura-api';
import { Builder } from 'xml2js';
import { readFileSync, writeFileSync } from 'fs';
import { createRequire } from 'module';
import * as turf from '@turf/turf';
import countries from 'world-countries';
import { parseArgs } from 'node:util';


const require = createRequire(import.meta.url);

function loadCountryGeoJSON(isoCode) {
  // countries.find(c => c.cca3 === isoCode);
  try {
    const countryCode = isoCode.toLowerCase();
    const geoJSONPath = require.resolve(`world-countries/data/${countryCode}.geo.json`);
    return JSON.parse(readFileSync(geoJSONPath, 'utf8'));
  } catch (error) {
    console.error(`Error loading GeoJSON for ${isoCode}:`, error.message);
    return null;
  }
}

// Cache for loaded country data
const countryGeoCache = new Map();

// Point-in-polygon check using turf.js
function isPointInCountry(lat, lng, isoCode) {
  // Get country GeoJSON from cache or load it
  if (!countryGeoCache.has(isoCode)) {
    const geoJSON = loadCountryGeoJSON(isoCode);
    if (!geoJSON) return false;
    countryGeoCache.set(isoCode, geoJSON);
  }
  
  const countryGeo = countryGeoCache.get(isoCode);
  const point = turf.point([lng, lat]);

  // The GeoJSON files should have a FeatureCollection with a single feature
  const countryFeature = countryGeo.features[0];
  if (!countryFeature || !countryFeature.geometry) {
    console.warn(`Warning: Invalid geometry data for ${isoCode}`);
    return false;
  }

  try {
    // For MultiPolygon geometries, we need to check each polygon
    if (countryFeature.geometry.type === 'MultiPolygon') {
      return countryFeature.geometry.coordinates.some(polygon => {
        try {
          return turf.booleanPointInPolygon(point, {
            type: 'Polygon',
            coordinates: polygon
          });
        } catch (e) {
          console.warn(`Warning: Invalid polygon data in ${isoCode}`);
          return false;
        }
      });
    }
    // For single Polygon geometries
    return turf.booleanPointInPolygon(point, countryFeature.geometry);
  } catch (e) {
    console.warn(`Warning: Error checking point in ${isoCode}:`, e.message);
    return false;
  }
}

// Command line arguments parsing
const options = {
  sleep : {
    type: 'string',
    short: 's'
  },
  retries : {
    type: 'string',
    short: 'r'
  },
  interval : {
    type: 'string',
    short: 'i'
  },
  verbose: {
    type: 'boolean',
    short: 'v'
  },
  out: {
    type: 'string',
    short: 'o'
  },
  maxplace: {
    type: 'string',
  },
  help: {
    type: 'boolean',
    short: 'h'
  }
};

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  options: options,
  allowPositionals: true
});

const verbose = values.verbose || false;
const outFile = values.out || null;
const showHelp = values.help || false;
const SLEEP_MS = parseInt(values.interval) || 50;
const MAX_RETRIES = parseInt(values.retries) || 10;
const TIMEOUT_MS = parseFloat(values.sleep) * 60 * 1000 || 5*60*1000; // in msec
const MAX_PLACES = parseInt(values.maxplace) || Infinity;

// country & filename
const TARGET_COUNTRY = positionals[0].toUpperCase();
if (!countries.find(c => c.cca3 === TARGET_COUNTRY)) {
  console.error(`Error: Invalid country code "${TARGET_COUNTRY}"`);
  console.error('\nFind all 3-letter country codes by running node ao2gpx.mjs help');
  process.exit(1);
}

const TARGET_COUNTRY_NAME = countries.find(c => c.cca3 === TARGET_COUNTRY).name.common;
const OUT_FILE = outFile || `atlas-obscura_${TARGET_COUNTRY}.gpx`;

// Usage and help
if (showHelp || positionals.length === 0) {
  console.error('Usage: node ao2gpx.mjs [OPTIONS] COUNTRY_CODE');
  console.error('Options:');
  console.error('  -s, --sleep     SLEEP      Time in minutes to sleep when rate-limited (default: 5)');
  console.error('  -r, --retries   RETRIES    Max nr of sleeps due to rate limiting before just giving up (default: 10)');
  console.error('  -i, --interval  INTERVAL   Milliseconds to wait between detail requests (to prevent clobbering Atlas Obscura too much) (default: 50)');
  console.error('  -v, --verbose              Enable verbose output');
  console.error('  -o, --out       PATH       Specify output file path (defaults to atlas-obscura_COUNTRYCODE.gpx in working directory)');
  console.error('  --maxplace      MAXPLACES  Max number of places to include (useful for testing, default: all)');
  console.error('  -h, --help                 Show this help message');
  console.error('\nExample: node ao2gpx.mjs -o path/to/gpx/files/netherlands.gpx NLD');
  console.error('\nAvailable country codes:');
  console.error(countries.map(c => c.cca3).sort().join(', '));
  console.error('\nFind all 3-letter country codes here: https://en.wikipedia.org/wiki/List_of_ISO_3166_country_codes');
  process.exit(showHelp ? 0 : 1);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // 1. Get all places
  let places;
  places = await atlasObscura.placesAll();
  if (!places) {
      console.error('\n\n')
      console.error('Error: You are probably being rate-limited by Atlas Obscura. Please try again later.');
      process.exit(1);
  }

  console.log(`Found ${places.length} total places in Atlas Obscura`);

  // 2. Filter by country
  console.log(`Finding places in ${TARGET_COUNTRY_NAME}...`);
  const inCountry = [];
  let processed = 0;
  for (const p of places) {
    processed++;
    if (processed % 100 === 0 && verbose) {
      console.log(`Processed ${processed}/${places.length} places...`);
    }
    
    if (isPointInCountry(p.lat, p.lng, TARGET_COUNTRY)) {
      inCountry.push(p);
      if (inCountry.length >= MAX_PLACES) break;
    }
  }
  console.log(`Found ${inCountry.length} places inside ${TARGET_COUNTRY_NAME}`);

  // 3. Get full details for each
const waypoints = [];
for (let i = 0; i < inCountry.length; i++) {
  const stub = inCountry[i];
  console.log(`[${i+1}/${inCountry.length}] id=${stub.id}`);

  let detail;
  let retries = 0;

  while (!detail && retries < MAX_RETRIES) {
    try {
      detail = await atlasObscura.placeFull(stub.id);
    } catch (err) {
      if (err.message?.includes('Cannot read properties of null')) {
        retries++;
        console.warn(`Rate-limited (attempt ${retries}). Sleeping ${TIMEOUT_MS/1000/60} min before trying again...`);
        await sleep(TIMEOUT_MS);
      } else {
        throw err; // non-rate-limit error should just be thrown
      }
    }
  }

  if (!detail) {
    console.error(`Failed to fetch id=${stub.id} after ${MAX_RETRIES} attempts.`);
    system.exit(1);
  }

  waypoints.push({
    $: { lat: detail.coordinates.lat, lon: detail.coordinates.lng },
    name: detail.title,
    desc: `${detail.url || ''}\n${detail.subtitle || ''}\n\n${detail.description || ''}\n\n${detail.directions || ''}`.trim(),
    link: { $: { href: detail.thumbnail_url } }, // thumbnail, not direct link, as software like OSMand renders the image it sees here
    src: 'Atlas Obscura',
  });

  await sleep(SLEEP_MS);
}

  // 4. Build GPX object
  const obj = {
    gpx: {
      $: {
        version: '1.1',
        creator: 'ao2gpx',
        xmlns: 'http://www.topografix.com/GPX/1/1'
      },
      metadata: {
        name: `Atlas Obscura Places in ${TARGET_COUNTRY_NAME}`,
        desc: `Places from Atlas Obscura located in ${TARGET_COUNTRY_NAME}. Generated on ${new Date().toISOString()}.`,
        link: { $: { href: 'https://www.atlasobscura.com/'  } }
      },
      wpt: waypoints
    }
  };

  // 5. Convert to XML and save
  const xml = new Builder({ headless: true, renderOpts: { pretty: true, indent: '  ' } }).buildObject(obj);
  writeFileSync(OUT_FILE, xml, 'utf8');
  console.log(`GPX written to ${OUT_FILE}`);
})().catch(console.error);