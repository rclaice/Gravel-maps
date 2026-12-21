# Gravel maps

Interactive map of 2027 gravel rides and races across Texas, Oklahoma, New Mexico, Colorado, and surrounding states (Arkansas, Kansas, Louisiana, and Mississippi).

**Live site:** [https://rclaice.github.io/Gravel-maps/](https://rclaice.github.io/Gravel-maps/)

This is a zero-build static site. GitHub Pages can serve it directly from the repository root.

## GitHub Pages

1. Merge this work to `main`.
2. In the repository, open **Settings → Pages**.
3. Set **Source** to **Deploy from a branch**.
4. Choose branch `main` and folder `/ (root)`.
5. Save. The site publishes at the URL above.

`.nojekyll` is included so GitHub Pages serves the files as-is.

## Local preview

From the repository root:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Update the event list

Edit `data/events.json`.

Each event needs:

- `id`, `name`, `start` (`YYYY-MM-DD`, or empty for TBA), `dateLabel`
- `month` (`1`–`12`, or `0` for TBA), `season` (`Winter`, `Spring`, `Summer`, `Fall`, or `TBA`)
- `city`, `st`, `lat`, `lng`, `mi` (straight-line miles from Austin)
- `dist` (human-readable course lengths), `distancesMi` (numeric miles used by the length filter)
- `url` (official or registration page), `status` (`confirmed` or `tba`)
- `elevation` (verified feet, or `null` if unpublished)
- `elevationNote`, `courseUrl`, `routeMaps` (`[{ "label", "url" }]`), `terrain`

Do not invent elevation numbers or route-map URLs. If an organizer has not published them, leave `elevation` as `null` and link the official event or course page. The map will show **Not yet published**.

The homepage marker is Austin (`30.2672, -97.7431`) with a 600-mile radius ring as a reference from home base. The distance filter defaults to **All**, so events beyond 600 miles in Colorado and western New Mexico stay visible until you narrow the range.

## Data notes

- 86 events have confirmed 2027 dates. Twenty-one recurring events are TBA and stay hidden until **Show TBA events** is on.
- Coverage includes Texas, Oklahoma, New Mexico, Colorado, Arkansas, Kansas, Louisiana, and Mississippi.
- Dates, cities, coordinates, distances from Austin, and official URLs come from the verified 2027 dataset checked on Dec 21, 2026.
- Elevation and route maps were added only from official event pages or organizer-linked RideWithGPS / Garmin courses. Prior-year figures are labeled with that year.
