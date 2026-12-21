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
    count: document.getElementById("count"),
    list: document.getElementById("event-list"),
    drawer: document.getElementById("drawer"),
    drawerBody: document.getElementById("drawer-body"),
    drawerClose: document.getElementById("drawer-close"),
    backdrop: document.getElementById("drawer-backdrop"),
  };

  let home = { lat: 30.2672, lng: -97.7431, radiusMi: 600 };
  let events = [];
  let selectedId = null;
  let map;
  let cluster;
  let tileLayer;
  let markersById = {};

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
        '<span class="badge ' + escapeHtml(seasonKey(event)) + '">' + escapeHtml(event.status === "tba" ? "2027 TBA" : event.season) + "</span>";
      btn.addEventListener("click", function () {
        selectEvent(event.id, true);
      });
      li.appendChild(btn);
      els.list.appendChild(li);
    });
  }

  function renderMarkers(list) {
    cluster.clearLayers();
    markersById = {};
    list.forEach(function (event) {
      const marker = L.marker([event.lat, event.lng], {
        icon: iconFor(event, event.id === selectedId),
        title: event.name,
      });
      marker.bindTooltip(
        "<strong>" + escapeHtml(event.name) + "</strong>" +
          escapeHtml(event.dateLabel) + "<br>" +
          escapeHtml(event.city + ", " + event.st) + "<br>" +
          escapeHtml(event.dist),
        { direction: "top", className: "event-tip", opacity: 1 }
      );
      marker.on("click", function () {
        selectEvent(event.id, false);
      });
      markersById[event.id] = marker;
      cluster.addLayer(marker);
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

  function openDrawer(event) {
    els.drawer.hidden = false;
    els.backdrop.hidden = false;
    els.drawerBody.innerHTML =
      '<div class="status-row">' +
        '<span class="badge ' + (event.status === "tba" ? "TBA" : "confirmed") + '">' +
          (event.status === "tba" ? "2027 TBA" : "Confirmed 2027") +
        "</span>" +
        '<span class="badge ' + escapeHtml(seasonKey(event)) + '">' + escapeHtml(seasonKey(event)) + "</span>" +
      "</div>" +
      '<h2 id="drawer-title">' + escapeHtml(event.name) + "</h2>" +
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
  }

  function closeDrawer() {
    els.drawer.hidden = true;
    els.backdrop.hidden = true;
  }

  function selectEvent(id, pan) {
    selectedId = id;
    const event = events.find(function (item) { return item.id === id; });
    if (!event) return;
    renderList(sortEvents(filteredEvents()));
    Object.keys(markersById).forEach(function (markerId) {
      const marker = markersById[markerId];
      const item = events.find(function (ev) { return ev.id === markerId; });
      if (item) marker.setIcon(iconFor(item, markerId === selectedId));
    });
    const card = els.list.querySelector('[data-id="' + id + '"]');
    if (card) card.scrollIntoView({ block: "nearest" });
    if (pan) {
      map.setView([event.lat, event.lng], Math.max(map.getZoom(), 8), { animate: true });
    }
    const marker = markersById[id];
    if (marker) cluster.zoomToShowLayer(marker, function () {});
    openDrawer(event);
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
    }
    if (fit) {
      const f = currentFilters();
      const showingRegion = !f.q && f.season === "all" && f.month === "all" && f.state === "all" &&
        f.radius === "all" && f.length === "all";
      if (showingRegion) {
        map.fitBounds(REGION_BOUNDS, { padding: [8, 8] });
      } else if (list.length) {
        const bounds = L.latLngBounds(list.map(function (event) { return [event.lat, event.lng]; }));
        map.fitBounds(bounds.pad(0.18), { maxZoom: 8, padding: [36, 36] });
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
    refresh(true);
  }

  function initMap() {
    map = L.map("map", { zoomControl: true, scrollWheelZoom: true }).setView([37.0, -95.75], 4);
    setBasemap("voyager");
    L.circle([home.lat, home.lng], {
      radius: home.radiusMi * 1609.344,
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
  }

  function bindUi() {
    els.search.addEventListener("input", function () { refresh(false); });
    [els.season, els.month, els.state, els.radius, els.length, els.tba].forEach(function (el) {
      el.addEventListener("change", function () { refresh(true); });
    });
    els.reset.addEventListener("click", resetFilters);
    els.drawerClose.addEventListener("click", closeDrawer);
    els.backdrop.addEventListener("click", closeDrawer);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeDrawer();
    });
    document.querySelectorAll(".basemap button").forEach(function (btn) {
      btn.addEventListener("click", function () { setBasemap(btn.dataset.base); });
    });
    window.addEventListener("resize", function () {
      map.invalidateSize();
      refresh(true);
    });
  }

  fetch("data/events.json?v=48states")
    .then(function (response) {
      if (!response.ok) throw new Error("Could not load events.json");
      return response.json();
    })
    .then(function (payload) {
      home = payload.home || home;
      events = payload.events || [];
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
