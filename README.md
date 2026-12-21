# Gravel maps

Interactive map of 2027 gravel rides and races within 600 miles of Austin, Texas.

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

The homepage marker is Austin (`30.2672, -97.7431`) with a 600-mile radius ring.

## Data notes

- 54 events have confirmed 2027 dates. Seven recurring events are TBA and stay hidden until **Show TBA events** is on.
- Dates, cities, coordinates, distances from Austin, and official URLs come from the verified 2027 dataset checked on Dec 21, 2026.
- Elevation and route maps were added only from official event pages or organizer-linked RideWithGPS / Garmin courses. Prior-year figures are labeled with that year.
