# Gravel maps

Interactive map of confirmed 2027 gravel rides and races across all 48 contiguous U.S. states. Austin is home base, with a 600-mile reference ring. Click a ride to zoom to a 50-mile view around its start. Verified GPS route overlays appear when a public track is available.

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

## GPS route overlays

Verified public GPS tracks live under `data/routes/`:

- `data/routes/index.json` maps each event `id` to its track count. The page loads only this compact manifest up front.
- `data/routes/<event_id>.json` holds that event's `sourceUrl`, `sourceLabel`, and `tracks` array (`name`, `distanceMi`, `elevationFt`, `sourceUrl`, `coords` as `[lat, lng]` pairs). The map fetches a ride's file only when that ride is selected, then keeps it in memory.

Do not invent GPS tracks. If a ride has no public route yet, omit it from `data/routes/` and leave the official `routeMaps` links in `data/events.json`.

The homepage marker is Austin (`30.2672, -97.7431`) with a 600-mile radius ring as a reference from home base. The distance filter defaults to **All**, with ranges for ≤ 1,200 mi, ≤ 600 mi, ≤ 300 mi, and ≤ 150 mi, so events across the country stay visible until you narrow the range.

## Data notes

- 196 events have confirmed 2027 dates. Thirty-three recurring events are TBA and stay hidden until **Show TBA events** is on (229 events total).
- Coverage includes all 48 contiguous U.S. states. Alaska and Hawaii are not included.
- Dates, cities, coordinates, distances from Austin, and official URLs come from the verified 2027 dataset checked on Dec 21, 2026.
- Elevation and route maps were added only from official event pages or organizer-linked RideWithGPS / Garmin courses. Prior-year figures are labeled with that year. Elevation and route maps appear only when the organizer has published them.
- 104 events have verified GPS overlays (300 tracks across 33 states), loaded on demand from `data/routes/`. Pi Day Roubaix uses the Mora County start from its RideWithGPS track.
