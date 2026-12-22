(function () {
  const STATE_NAMES = {
    AL: "Alabama",
    AZ: "Arizona",
    AR: "Arkansas",
    CA: "California",
    CO: "Colorado",
    CT: "Connecticut",
    DE: "Delaware",
    FL: "Florida",
    GA: "Georgia",
    ID: "Idaho",
    IL: "Illinois",
    IN: "Indiana",
    IA: "Iowa",
    KS: "Kansas",
    KY: "Kentucky",
    LA: "Louisiana",
    ME: "Maine",
    MD: "Maryland",
    MA: "Massachusetts",
    MI: "Michigan",
    MN: "Minnesota",
    MS: "Mississippi",
    MO: "Missouri",
    MT: "Montana",
    NE: "Nebraska",
    NV: "Nevada",
    NH: "New Hampshire",
    NJ: "New Jersey",
    NM: "New Mexico",
    NY: "New York",
    NC: "North Carolina",
    ND: "North Dakota",
    OH: "Ohio",
    OK: "Oklahoma",
    OR: "Oregon",
    PA: "Pennsylvania",
    RI: "Rhode Island",
    SC: "South Carolina",
    SD: "South Dakota",
    TN: "Tennessee",
    TX: "Texas",
    UT: "Utah",
    VT: "Vermont",
    VA: "Virginia",
    WA: "Washington",
    WV: "West Virginia",
    WI: "Wisconsin",
    WY: "Wyoming",
  };

  const SEASON_COLORS = {
    Winter: "#3d6d8c",
    Spring: "#3f7d4e",
    Summer: "#c4842a",
    Fall: "#b5522a",
    TBA: "#7a746c",
  };

  const ROUTE_COLORS = ["#d7263d", "#1b6ca8", "#1f8a4c", "#e07a1f"];
  const ASSET_VERSION = "routes1";
  const RIDE_RADIUS_MI = 50;
  const METERS_PER_MILE = 1609.344;

  const REGION_BOUNDS = [
    [24.5, -125.0],
    [49.5, -66.5],
  ];

  const BASEMAPS = {
    voyager: {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      attribution: "Tiles &copy; Esri &mdash; Source: Esri, OpenStreetMap contributors",
    },
    positron: {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors",
    },
    topo: {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
      attribution: "Tiles &copy; Esri &mdash; Esri, USGS, NOAA, and the GIS community",
    },
  };

  const els = {
    search: document.getElementById("search"),
    season: document.getElementById("season"),
    month: document.getElementById("month"),
    state: document.getElementById("state"),
    radius: document.getElementById("radius"),
    length: document.getElementById("length"),
    tba: document.getElementById("tba"),
    reset: document.getElementById("reset"),
    resetMap: document.getElementById("reset-map"),
    count: document.getElementById("count"),
    list: document.getElementById("event-list"),
    drawer: document.getElementById("drawer"),
    drawerBody: document.getElementById("drawer-body"),
    drawerClose: document.getElementById("drawer-close"),
    backdrop: document.getElementById("drawer-backdrop"),
  };

  let home = { lat: 30.2672, lng: -97.7431, radiusMi: 600 };
  let events = [];
  let routeIndex = {};
  let selectedId = null;
  let map;
  let cluster;
  let tileLayer;
  let markersById = {};
  let selectedMarker = null;
  let rideRadiusCircle = null;
  let routeLayer = null;
  let startMarker = null;
  let overlayTracks = [];
  let routeRequestId = 0;
  const routeCache = {};

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function seasonKey(event) {
    return event.status === "tba" ? "TBA" : event.season;
  }

  function hasGpsRoutes(event) {
    return Boolean(event && routeIndex[event.id]);
  }

  function matchesLength(event, bucket) {
    if (bucket === "all") return true;
    const distances = event.distancesMi || [];
    if (!distances.length) return false;
    return distances.some(function (mi) {
      if (bucket === "short") return mi < 50;
      if (bucket === "mid") return mi >= 50 && mi < 100;
      if (bucket === "long") return mi >= 100;
      return true;
    });
  }

  function currentFilters() {
    return {
      q: els.search.value.trim().toLowerCase(),
      season: els.season.value,
      month: els.month.value,
      state: els.state.value,
      radius: els.radius.value,
      length: els.length.value,
      tba: els.tba.checked,
    };
  }

  function filteredEvents() {
    const f = currentFilters();
    return events.filter(function (event) {
      if (event.status === "tba" && !f.tba) return false;
      if (f.season !== "all" && event.season !== f.season) return false;
      if (f.month !== "all" && String(event.month) !== f.month) return false;
      if (f.state !== "all" && event.st !== f.state) return false;
      if (f.radius !== "all" && event.mi > Number(f.radius)) return false;
      if (!matchesLength(event, f.length)) return false;
      if (f.q) {
        const hay = [event.name, event.city, event.st, STATE_NAMES[event.st], event.dist, event.terrain, event.dateLabel]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(f.q)) return false;
      }
      return true;
    });
  }

  function sortEvents(list) {
    return list.slice().sort(function (a, b) {
      if (a.status !== b.status) return a.status === "confirmed" ? -1 : 1;
      if (a.start && b.start) return a.start.localeCompare(b.start) || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });
  }

  function setBasemap(name) {
    const spec = BASEMAPS[name] || BASEMAPS.voyager;
    if (tileLayer) map.removeLayer(tileLayer);
    tileLayer = L.tileLayer(spec.url, { attribution: spec.attribution, maxZoom: 16 }).addTo(map);
    document.querySelectorAll(".basemap button").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.base === name);
    });
  }

  function iconFor(event, selected) {
    const color = SEASON_COLORS[seasonKey(event)];
    const size = selected ? 20 : 16;
    return L.divIcon({
      className: "",
      html: '<div class="marker-dot' + (selected ? " selected" : "") + '" style="background:' + color + '"></div>',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  }

  function formatMiles(value) {
    if (value == null || value === "") return "";
    const num = Number(value);
    if (!Number.isFinite(num)) return String(value) + " mi";
    return (Math.round(num * 10) / 10).toString().replace(/\.0$/, "") + " mi";
  }

  function formatElevation(value) {
    if (value == null || value === "") return "";
    const num = Number(value);
    if (!Number.isFinite(num)) return "";
    return Math.round(num).toLocaleString("en-US") + " ft";
  }

  function trackMeta(track) {
    const parts = [];
    if (track.distanceMi != null) parts.push(formatMiles(track.distanceMi));
    const elev = formatElevation(track.elevationFt);
    if (elev) parts.push(elev + " gain");
    return parts.join(" · ");
  }

  function trackTooltip(track) {
    const meta = trackMeta(track);
    return "<strong>" + escapeHtml(track.name || "Course") + "</strong>" + (meta ? escapeHtml(meta) : "");
  }

  function renderList(list) {
    els.list.innerHTML = "";
    if (!list.length) {
      const empty = document.createElement("li");
      empty.className = "note";
      empty.style.padding = "16px";
      empty.textContent = "No events match these filters.";
      els.list.appendChild(empty);
      return;
    }
    list.forEach(function (event) {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "event-card" + (event.id === selectedId ? " active" : "");
      btn.dataset.id = event.id;
      btn.innerHTML =
        '<span class="when">' + escapeHtml(event.dateLabel) + "</span>" +
        "<strong>" + escapeHtml(event.name) + "</strong>" +
        '<span class="meta">' + escapeHtml(event.city + ", " + event.st) + " · " + event.mi + " mi from Austin</span>" +
        '<span class="meta">' + escapeHtml(event.dist) + "</span>" +
        '<span class="badge-row">' +
          '<span class="badge ' + escapeHtml(seasonKey(event)) + '">' + escapeHtml(event.status === "tba" ? "2027 TBA" : event.season) + "</span>" +
          (hasGpsRoutes(event) ? '<span class="badge gps">GPS</span>' : "") +
        "</span>";
      btn.addEventListener("click", function () {
        selectEvent(event.id);
      });
      li.appendChild(btn);
      els.list.appendChild(li);
    });
  }

  function bindEventMarker(marker, event) {
    marker.bindTooltip(
      "<strong>" + escapeHtml(event.name) + "</strong>" +
        escapeHtml(event.dateLabel) + "<br>" +
        escapeHtml(event.city + ", " + event.st) + "<br>" +
        escapeHtml(event.dist),
      { direction: "top", className: "event-tip", opacity: 1 }
    );
    marker.on("click", function () {
      selectEvent(event.id);
    });
  }

  function renderMarkers(list) {
    cluster.clearLayers();
    if (selectedMarker) {
      map.removeLayer(selectedMarker);
      selectedMarker = null;
    }
    markersById = {};
    list.forEach(function (event) {
      const selected = event.id === selectedId;
      const marker = L.marker([event.lat, event.lng], {
        icon: iconFor(event, selected),
        title: event.name,
        zIndexOffset: selected ? 400 : 0,
      });
      bindEventMarker(marker, event);
      markersById[event.id] = marker;
      if (selected) {
        selectedMarker = marker.addTo(map);
      } else {
        cluster.addLayer(marker);
      }
    });
  }

  function elevationHtml(event) {
    if (event.elevation) {
      return escapeHtml(event.elevation) +
        (event.elevationNote ? '<div class="note">' + escapeHtml(event.elevationNote) + "</div>" : "");
    }
    const extra = event.elevationNote && event.elevationNote !== "Not yet published"
      ? '<div class="note">' + escapeHtml(event.elevationNote) + "</div>"
      : "";
    return '<span class="unpublished">Not yet published</span>' + extra;
  }

  function routeHtml(event) {
    const links = event.routeMaps || [];
    if (!links.length) {
      return '<span class="unpublished">Not yet published</span> · <a href="' + escapeHtml(event.courseUrl || event.url) + '" target="_blank" rel="noopener">Official event page</a>';
    }
    return '<div class="route-links">' + links.map(function (link) {
      return '<a href="' + escapeHtml(link.url) + '" target="_blank" rel="noopener">' + escapeHtml(link.label) + "</a>";
    }).join("") + "</div>";
  }

  function courseRoutesHtml(event, payload, status) {
    if (!hasGpsRoutes(event)) {
      return '<div class="course-routes" id="course-routes">' +
        '<h3>Course Routes</h3>' +
        '<p class="note">No public GPS track yet. Official route maps stay linked above when the organizer has published them.</p>' +
      "</div>";
    }
    if (status === "loading") {
      return '<div class="course-routes" id="course-routes">' +
        "<h3>Course Routes</h3>" +
        '<p class="note">Loading verified GPS tracks…</p>' +
      "</div>";
    }
    if (status === "error" || !payload) {
      return '<div class="course-routes" id="course-routes">' +
        "<h3>Course Routes</h3>" +
        '<p class="note">Could not load the GPS tracks for this ride.</p>' +
      "</div>";
    }
    const tracks = payload.tracks || [];
    const sourceUrl = payload.sourceUrl || "";
    const sourceLabel = payload.sourceLabel || "Official source route";
    const items = tracks.map(function (track, index) {
      const color = ROUTE_COLORS[index % ROUTE_COLORS.length];
      const meta = trackMeta(track);
      return '<li class="course-route" data-track-index="' + index + '">' +
        '<label class="course-route-toggle">' +
          '<input type="checkbox" class="track-visible" data-track-index="' + index + '" checked>' +
          '<i class="route-swatch" style="background:' + color + '"></i>' +
          "<span>" +
            "<strong>" + escapeHtml(track.name || "Course " + (index + 1)) + "</strong>" +
            (meta ? '<span class="meta">' + escapeHtml(meta) + "</span>" : "") +
          "</span>" +
        "</label>" +
        '<button type="button" class="fit-route" data-track-index="' + index + '">Fit route</button>' +
      "</li>";
    }).join("");
    return '<div class="course-routes" id="course-routes">' +
      "<h3>Course Routes</h3>" +
      (sourceUrl
        ? '<p class="course-source"><a href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener">' +
            escapeHtml(sourceLabel) + " source</a></p>"
        : "") +
      '<ul class="course-route-list">' + items + "</ul>" +
    "</div>";
  }

  function bindCourseRouteControls() {
    const root = document.getElementById("course-routes");
    if (!root) return;
    root.querySelectorAll(".track-visible").forEach(function (input) {
      input.addEventListener("change", function () {
        setTrackVisible(Number(input.dataset.trackIndex), input.checked);
      });
    });
    root.querySelectorAll(".fit-route").forEach(function (btn) {
      btn.addEventListener("click", function () {
        fitTrack(Number(btn.dataset.trackIndex));
      });
    });
  }

  function openDrawer(event, payload, status) {
    els.drawer.hidden = false;
    els.backdrop.hidden = false;
    els.drawerBody.innerHTML =
      '<div class="status-row">' +
        '<span class="badge ' + (event.status === "tba" ? "TBA" : "confirmed") + '">' +
          (event.status === "tba" ? "2027 TBA" : "Confirmed 2027") +
        "</span>" +
        '<span class="badge ' + escapeHtml(seasonKey(event)) + '">' + escapeHtml(seasonKey(event)) + "</span>" +
        (hasGpsRoutes(event) ? '<span class="badge gps">GPS</span>' : "") +
      "</div>" +
      '<h2 id="drawer-title">' + escapeHtml(event.name) + "</h2>" +
      courseRoutesHtml(event, payload, status) +
      '<dl class="detail-grid">' +
        "<div><dt>2027 date</dt><dd>" + escapeHtml(event.dateLabel) + "</dd></div>" +
        "<div><dt>Location</dt><dd>" + escapeHtml(event.city + ", " + event.st) + "</dd></div>" +
        "<div><dt>From Austin</dt><dd>" + event.mi + (event.mi === 1 ? " straight-line mile" : " straight-line miles") + "</dd></div>" +
        "<div><dt>Course lengths</dt><dd>" + escapeHtml(event.dist) + "</dd></div>" +
        "<div><dt>Elevation gain</dt><dd>" + elevationHtml(event) + "</dd></div>" +
        "<div><dt>Route maps</dt><dd>" + routeHtml(event) + "</dd></div>" +
        "<div><dt>Surface / terrain</dt><dd>" + (event.terrain ? escapeHtml(event.terrain) : '<span class="unpublished">Not yet published</span>') + "</dd></div>" +
        "<div><dt>Official website</dt><dd><a class=\"primary-link\" href=\"" + escapeHtml(event.url) + "\" target=\"_blank\" rel=\"noopener\">" + escapeHtml(event.url) + "</a></dd></div>" +
      "</dl>";
    bindCourseRouteControls();
  }

  function updateCourseRoutes(event, payload, status) {
    const current = document.getElementById("course-routes");
    if (!current || selectedId !== event.id) return;
    current.outerHTML = courseRoutesHtml(event, payload, status);
    bindCourseRouteControls();
  }

  function closeDrawer() {
    els.drawer.hidden = true;
    els.backdrop.hidden = true;
  }

  function clearRideRadius() {
    if (rideRadiusCircle) {
      map.removeLayer(rideRadiusCircle);
      rideRadiusCircle = null;
    }
  }

  function clearRouteOverlay() {
    overlayTracks = [];
    if (routeLayer) {
      routeLayer.clearLayers();
    }
    if (startMarker) {
      map.removeLayer(startMarker);
      startMarker = null;
    }
  }

  function clearRideFocus() {
    routeRequestId += 1;
    clearRideRadius();
    clearRouteOverlay();
  }

  function drawRideRadius(event) {
    clearRideRadius();
    rideRadiusCircle = L.circle([event.lat, event.lng], {
      radius: RIDE_RADIUS_MI * METERS_PER_MILE,
      color: "#b5522a",
      weight: 1.7,
      opacity: 0.85,
      dashArray: "7 8",
      fillColor: "#b5522a",
      fillOpacity: 0.05,
      interactive: false,
    }).addTo(map);
  }

  function prepareMapFit() {
    if (map && map._animatingZoom && typeof map._onZoomTransitionEnd === "function") {
      map._onZoomTransitionEnd();
    }
  }

  function mapPadding() {
    const desktop = window.innerWidth > 900;
    if (desktop) {
      return { paddingTopLeft: [40, 40], paddingBottomRight: [460, 56] };
    }
    const mapHeight = document.getElementById("map").clientHeight || 280;
    const mapRect = document.getElementById("map").getBoundingClientRect();
    const drawerRect = els.drawer.hidden ? null : els.drawer.getBoundingClientRect();
    const overlap = drawerRect ? Math.max(0, mapRect.bottom - drawerRect.top) : 0;
    const bottom = Math.min(Math.round(mapHeight * 0.42), Math.max(48, Math.round(overlap + 16)));
    return { paddingTopLeft: [24, 36], paddingBottomRight: [24, bottom] };
  }

  function fitRideRadius(event) {
    const bounds = L.latLng(event.lat, event.lng).toBounds(RIDE_RADIUS_MI * METERS_PER_MILE * 2);
    const padding = mapPadding();
    prepareMapFit();
    map.invalidateSize();
    map.fitBounds(bounds, {
      paddingTopLeft: padding.paddingTopLeft,
      paddingBottomRight: padding.paddingBottomRight,
      animate: window.innerWidth > 900,
      maxZoom: 11,
    });
  }

  function fitTrack(index) {
    const item = overlayTracks[index];
    if (!item || !item.coords.length) return;
    const bounds = L.latLngBounds(item.coords);
    const padding = mapPadding();
    prepareMapFit();
    map.invalidateSize();
    map.fitBounds(bounds.pad(0.12), {
      paddingTopLeft: padding.paddingTopLeft,
      paddingBottomRight: padding.paddingBottomRight,
      animate: window.innerWidth > 900,
      maxZoom: 13,
    });
  }

  function setTrackVisible(index, visible) {
    const item = overlayTracks[index];
    if (!item) return;
    item.visible = visible;
    [item.casing, item.line].forEach(function (layer) {
      if (!layer) return;
      if (visible) routeLayer.addLayer(layer);
      else routeLayer.removeLayer(layer);
    });
  }

  function drawRouteOverlay(event, payload) {
    clearRouteOverlay();
    const tracks = (payload && payload.tracks) || [];
    if (!tracks.length) return;
    tracks.forEach(function (track, index) {
      const coords = (track.coords || []).filter(function (pair) {
        return Array.isArray(pair) && pair.length >= 2;
      });
      if (coords.length < 2) return;
      const color = ROUTE_COLORS[index % ROUTE_COLORS.length];
      const casing = L.polyline(coords, {
        color: "#fffdf8",
        weight: 8,
        opacity: 0.92,
        lineJoin: "round",
        lineCap: "round",
        interactive: false,
      });
      const line = L.polyline(coords, {
        color: color,
        weight: 4.5,
        opacity: 0.95,
        lineJoin: "round",
        lineCap: "round",
      });
      line.bindTooltip(trackTooltip(track), {
        sticky: true,
        className: "event-tip route-tip",
        opacity: 1,
      });
      routeLayer.addLayer(casing);
      routeLayer.addLayer(line);
      overlayTracks[index] = {
        track: track,
        coords: coords,
        casing: casing,
        line: line,
        visible: true,
      };
    });
    const start = tracks[0] && tracks[0].coords && tracks[0].coords[0];
    if (start) {
      startMarker = L.marker(start, {
        icon: L.divIcon({
          className: "",
          html: '<div class="start-marker" title="Start"></div>',
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
        zIndexOffset: 500,
        title: "Start",
      }).bindTooltip("Start", { direction: "top", className: "event-tip" }).addTo(map);
    }
  }

  function loadEventRoutes(event) {
    if (!hasGpsRoutes(event)) return Promise.resolve(null);
    if (routeCache[event.id]) return Promise.resolve(routeCache[event.id]);
    return fetch("data/routes/" + encodeURIComponent(event.id) + ".json?v=" + ASSET_VERSION)
      .then(function (response) {
        if (!response.ok) throw new Error("Could not load routes for " + event.id);
        return response.json();
      })
      .then(function (payload) {
        routeCache[event.id] = payload;
        return payload;
      });
  }

  function selectEvent(id) {
    selectedId = id;
    const event = events.find(function (item) { return item.id === id; });
    if (!event) return;
    const requestId = ++routeRequestId;
    renderList(sortEvents(filteredEvents()));
    renderMarkers(sortEvents(filteredEvents()));
    const card = els.list.querySelector('[data-id="' + id + '"]');
    if (card && window.innerWidth > 900) card.scrollIntoView({ block: "nearest" });
    const cached = routeCache[event.id] || null;
    openDrawer(event, cached, hasGpsRoutes(event) ? (cached ? "ready" : "loading") : "none");
    if (window.innerWidth <= 900) {
      document.querySelector(".map-pane").scrollIntoView({ block: "start" });
    }
    drawRideRadius(event);
    fitRideRadius(event);
    window.setTimeout(function () {
      if (selectedId !== event.id) return;
      fitRideRadius(event);
    }, 120);
    clearRouteOverlay();
    if (!hasGpsRoutes(event)) return;
    if (cached) {
      drawRouteOverlay(event, cached);
      return;
    }
    loadEventRoutes(event)
      .then(function (payload) {
        if (requestId !== routeRequestId || selectedId !== event.id) return;
        drawRouteOverlay(event, payload);
        updateCourseRoutes(event, payload, "ready");
      })
      .catch(function (error) {
        console.error(error);
        if (requestId !== routeRequestId || selectedId !== event.id) return;
        updateCourseRoutes(event, null, "error");
      });
  }

  function dismissSelection() {
    selectedId = null;
    closeDrawer();
    clearRideFocus();
    renderList(sortEvents(filteredEvents()));
    renderMarkers(sortEvents(filteredEvents()));
  }

  function fitRegion() {
    prepareMapFit();
    map.fitBounds(REGION_BOUNDS, { padding: [8, 8], animate: false });
  }

  function resetMapView() {
    dismissSelection();
    fitRegion();
    if (window.innerWidth <= 900) {
      document.querySelector(".map-pane").scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }

  function refresh(fit) {
    const list = sortEvents(filteredEvents());
    const confirmed = list.filter(function (event) { return event.status === "confirmed"; }).length;
    const tbaCount = list.length - confirmed;
    els.count.textContent = list.length + " event" + (list.length === 1 ? "" : "s") +
      (els.tba.checked ? " shown, including " + tbaCount + " TBA" : " with confirmed 2027 dates");
    renderList(list);
    renderMarkers(list);
    if (selectedId && !list.some(function (event) { return event.id === selectedId; })) {
      selectedId = null;
      closeDrawer();
      clearRideFocus();
    }
    if (fit) {
      const f = currentFilters();
      const showingRegion = !f.q && f.season === "all" && f.month === "all" && f.state === "all" &&
        f.radius === "all" && f.length === "all";
      if (showingRegion) {
        fitRegion();
      } else if (list.length) {
        const bounds = L.latLngBounds(list.map(function (event) { return [event.lat, event.lng]; }));
        prepareMapFit();
        map.fitBounds(bounds.pad(0.18), { maxZoom: 8, padding: [36, 36], animate: false });
      }
    }
  }

  function resetFilters() {
    els.search.value = "";
    els.season.value = "all";
    els.month.value = "all";
    els.state.value = "all";
    els.radius.value = "all";
    els.length.value = "all";
    els.tba.checked = false;
    selectedId = null;
    closeDrawer();
    clearRideFocus();
    refresh(true);
  }

  function initMap() {
    map = L.map("map", { zoomControl: true, scrollWheelZoom: true }).setView([37.0, -95.75], 4);
    setBasemap("voyager");
    L.circle([home.lat, home.lng], {
      radius: home.radiusMi * METERS_PER_MILE,
      color: "#24382c",
      weight: 1.4,
      opacity: 0.55,
      fillColor: "#24382c",
      fillOpacity: 0.04,
    }).addTo(map);
    L.marker([home.lat, home.lng], {
      icon: L.divIcon({
        className: "",
        html: '<div class="home-marker" title="Austin, TX"></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      }),
      zIndexOffset: 600,
    }).bindTooltip("Austin, TX · home base", { direction: "top", className: "event-tip" }).addTo(map);

    cluster = L.markerClusterGroup({
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      disableClusteringAtZoom: 11,
      maxClusterRadius: 42,
    });
    map.addLayer(cluster);
    routeLayer = L.layerGroup().addTo(map);
  }

  function bindUi() {
    els.search.addEventListener("input", function () { refresh(false); });
    [els.season, els.month, els.state, els.radius, els.length, els.tba].forEach(function (el) {
      el.addEventListener("change", function () { refresh(true); });
    });
    els.reset.addEventListener("click", resetFilters);
    els.resetMap.addEventListener("click", resetMapView);
    els.drawerClose.addEventListener("click", dismissSelection);
    els.backdrop.addEventListener("click", dismissSelection);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") dismissSelection();
    });
    document.querySelectorAll(".basemap button").forEach(function (btn) {
      btn.addEventListener("click", function () { setBasemap(btn.dataset.base); });
    });
    window.addEventListener("resize", function () {
      map.invalidateSize();
    });
  }

  Promise.all([
    fetch("data/events.json?v=" + ASSET_VERSION).then(function (response) {
      if (!response.ok) throw new Error("Could not load events.json");
      return response.json();
    }),
    fetch("data/routes/index.json?v=" + ASSET_VERSION).then(function (response) {
      if (!response.ok) throw new Error("Could not load routes index");
      return response.json();
    }).catch(function (error) {
      console.error(error);
      return {};
    }),
  ])
    .then(function (results) {
      const payload = results[0];
      home = payload.home || home;
      events = payload.events || [];
      routeIndex = results[1] || {};
      const states = Array.from(new Set(events.map(function (event) { return event.st; }))).sort(function (a, b) {
        return (STATE_NAMES[a] || a).localeCompare(STATE_NAMES[b] || b);
      });
      states.forEach(function (st) {
        const option = document.createElement("option");
        option.value = st;
        option.textContent = STATE_NAMES[st] || st;
        els.state.appendChild(option);
      });
      initMap();
      bindUi();
      map.invalidateSize();
      refresh(true);
    })
    .catch(function (error) {
      els.count.textContent = "Could not load event data.";
      console.error(error);
    });
})();
