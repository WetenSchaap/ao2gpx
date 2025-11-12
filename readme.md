# ao2gpx

Convert Atlas Obscura locations into GPX files for use in your offline GPS device or mapping applications like [OSMand](https://osmand.net/).

This command line tool uses the [Atlas Obscura API](https://www.npmjs.com/package/atlas-obscura-api) to download coordinates, title, and details of Atlas Obscura places and generates a GPX file. You can download places by location country to limit the size (and thus API-usage) of the final GPX file.


## Usage

1. Clone & install dependencies:

   ```bash
   cd cli
   npm install
   ```

2. Generate GPX file for a country:

   ```bash
   node ao2gpx.mjs --out netherlands.gpx NLD
   ```

This will output `netherlands.gpx` in the current working directory, containing all Atlas Obscura places in the Netherlands as waymarks (see example below). Countries should be given as their three-letter code, find [those here](https://en.wikipedia.org/wiki/List_of_ISO_3166_country_codes). Other options are described below.

Countries with a relatively large amount of places will get you rate-limited or blocked by Atlas Obscura. To prevent this (and to prevent accidentally DDoSing Atlas Obscura), this tool takes a little brake if it detects it is being blocked. This means running this script may take quite a long time, but there is no real way around this.

```
Usage: node ao2gpx.mjs [OPTIONS] COUNTRY_CODE

Options:
  -s, --sleep     SLEEP      Time in minutes to sleep when rate-limited (default: 5)
  -r, --retries   RETRIES    Max nr of sleeps due to rate limiting before just giving up (default: 10)
  -i, --interval  INTERVAL   Milliseconds to wait between detail requests (to prevent clobbering Atlas Obscura too much) (default: 50)
  -v, --verbose              Enable verbose output
  -o, --out       PATH       Specify output file path (defaults to atlas-obscura_COUNTRYCODE.gpx in working directory)
  --maxplace      MAXPLACES  Max number of places to include (useful for testing, default: all)
  -h, --help                 Show this help message
```

## Example GPX output

```
<gpx version="1.1" creator="ao2gpx" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>Atlas Obscura Places in Rwanda</name>
    <desc>Places from Atlas Obscura located in Rwanda. Generated on 2025-11-12T14:57:43.601Z.</desc>
    <link href="https://www.atlasobscura.com/"/>
  </metadata>
  <wpt lat="-2.017136" lon="29.308282">
    <name>Nyamunini Island</name>
    <desc>https://www.atlasobscura.com/places/nyamunini-island
This breathtaking island on Rwanda’s Lake Kivu is a haven for thousands of fruit bats.

Known jokingly as...</desc>
    <link href="https://img.atlasobscura.com/e_YKl5hq-q4Lj4qOQWkrk2o5p1sG42Gn1f41uxrdKgk/rs:fill:200:200:1/g:ce/q:81/sm:1/scp:1/ar:1/aHR0cHM6Ly9hdGxh/cy1kZXYuczMuYW1h/em9uYXdzLmNvbS91/cGxvYWRzL3BsYWNl/X2ltYWdlcy8yMzBk/MGRmNS1lZjA5LTRh/YTktYmJmOS02Y2Mx/OTZiZDUzNGY5MzFh/NWUxZTg3ZDEwOWIx/NDNfNURDNTQ2NTIt/OUU0Mi00Mzc5LUJE/NkYtRjdBM0I3ODM3/NUY5LmpwZWc.jpg"/>
    <src>Atlas Obscura</src>
</gpx>
```

## Acknowledgments

- [Atlas Obscura](https://www.atlasobscura.com/) - (of course) for their amazing collection of interesting places.
- [atlas-obscura-api](https://www.npmjs.com/package/atlas-obscura-api) - this is basically just a front-end for their efforts.
