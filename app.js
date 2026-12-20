/* ==========================================================
   Семейный архивный альбом — интерактивная логика (UTF-8)
   Контракт данных: window.FAMILY_ARCHIVE_DATA
   ========================================================== */
(function () {
  'use strict';

  const FALLBACK_BRANCH_COLOR = '#6B6257';

  const DEFAULT_STATUS_LABELS = {
    verified: 'Подтверждено архивом',
    family: 'По памяти семьи',
    hypothesis: 'Рабочая гипотеза'
  };

  const data = window.FAMILY_ARCHIVE_DATA;
  if (!data || typeof data !== 'object') {
    const err = document.getElementById('data-error');
    if (err) err.hidden = false;
    return;
  }

  const branches = Array.isArray(data.branches) ? data.branches : [];
  const mapPoints = Array.isArray(data.mapPoints) ? data.mapPoints : [];
  const mapRoutes = Array.isArray(data.mapRoutes) ? data.mapRoutes : [];
  const treeData = data.tree && typeof data.tree === 'object' ? data.tree : {};
  const archiveLinks = Array.isArray(data.links) ? data.links : [];
  const glossary = Array.isArray(data.glossary) ? data.glossary : [];
  const familyQuestions = Array.isArray(data.familyQuestions) ? data.familyQuestions : [];
  const statusLabels = Object.assign({}, DEFAULT_STATUS_LABELS, data.statusLabels || {});

  const branchMap = new Map();
  branches.forEach(function (b) {
    if (b && b.id) branchMap.set(b.id, b);
  });

  const defaultBranchId = branches.length && branches[0] && branches[0].id ? branches[0].id : '';
  const state = {
    activeMapBranch: defaultBranchId,
    activeBranchTab: defaultBranchId,
    activeTreeBranch: defaultBranchId,
    activeLinksBranch: defaultBranchId,
    activeQuestionsBranch: defaultBranchId
  };

  const pointMap = new Map();
  mapPoints.forEach(function (p) {
    if (p && p.id) pointMap.set(p.id, p);
  });

  /* ---------- Безопасные утилиты ---------- */

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
      return '';
    } catch (_) {
      return '';
    }
  }

  function normalizeStatus(status) {
    if (status === 'verified' || status === 'family' || status === 'hypothesis') {
      return status;
    }
    return 'hypothesis';
  }

  function getBranchColor(branchId) {
    const branch = branchMap.get(branchId);
    if (branch && typeof branch.color === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(branch.color.trim())) {
      return branch.color.trim();
    }
    return FALLBACK_BRANCH_COLOR;
  }

  function getBranchShortName(branchId) {
    const branch = branchMap.get(branchId);
    if (branch) return branch.shortName || branch.name || branchId;
    return 'Семейный архив';
  }

  function renderStatusBadge(status) {
    const key = normalizeStatus(status);
    const label = statusLabels[key] || DEFAULT_STATUS_LABELS[key];
    return '<span class="status-badge status-' + key + '">' + escapeHtml(label) + '</span>';
  }

  function renderBranchChip(branchId) {
    const color = getBranchColor(branchId);
    const label = getBranchShortName(branchId);
    return '<span class="branch-chip" style="--branch-color:' + escapeHtml(color) + '">' + escapeHtml(label) + '</span>';
  }

  function renderExternalLinks(links, listClass) {
    if (!Array.isArray(links) || !links.length) return '';
    const items = links
      .map(function (link) {
        if (!link) return '';
        const href = safeUrl(link.url);
        if (!href) return '';
        const label = link.label || href;
        return '<li><a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' +
          escapeHtml(label) + ' <span aria-hidden="true">↗</span></a></li>';
      })
      .filter(Boolean);
    if (!items.length) return '';
    return '<ul class="' + escapeHtml(listClass) + '">' + items.join('') + '</ul>';
  }

  function isValidCoords(coords) {
    return Array.isArray(coords) &&
      coords.length === 2 &&
      typeof coords[0] === 'number' &&
      typeof coords[1] === 'number' &&
      Number.isFinite(coords[0]) &&
      Number.isFinite(coords[1]);
  }

  function resolveRouteCoords(endpoint) {
    if (isValidCoords(endpoint)) return endpoint;
    if (typeof endpoint === 'string' && pointMap.has(endpoint)) {
      const pt = pointMap.get(endpoint);
      if (isValidCoords(pt.coords)) return pt.coords;
    }
    return null;
  }

  /* ---------- 1. Hero-обложка и легенда ---------- */

  function renderHero() {
    const meta = data.meta || {};
    const titleEl = document.getElementById('hero-title');
    const subtitleEl = document.getElementById('hero-subtitle');
    const updatedWrap = document.getElementById('hero-updated-wrap');
    const updatedEl = document.getElementById('hero-updated');
    const footerUpdatedEl = document.getElementById('footer-updated');
    const statsEl = document.getElementById('hero-stats');
    const legendEl = document.getElementById('status-legend');

    if (meta.title && titleEl) {
      titleEl.textContent = meta.title;
      document.title = meta.title;
    }
    if (meta.subtitle && subtitleEl) {
      subtitleEl.textContent = meta.subtitle;
    }
    if (meta.updatedAt) {
      if (updatedEl && updatedWrap) {
        updatedEl.textContent = meta.updatedAt;
        updatedWrap.hidden = false;
      }
      if (footerUpdatedEl) {
        footerUpdatedEl.textContent = 'Обновлено: ' + meta.updatedAt + '.';
      }
    }

    if (statsEl && Array.isArray(meta.stats)) {
      statsEl.innerHTML = meta.stats.map(function (st) {
        if (!st) return '';
        return '<div class="stat-card">' +
          '<div class="stat-value">' + escapeHtml(st.value) + '</div>' +
          '<div class="stat-label">' + escapeHtml(st.label) + '</div>' +
          '</div>';
      }).join('');
    }

    if (legendEl) {
      legendEl.innerHTML =
        '<span class="legend-label">Достоверность сведений:</span>' +
        '<span class="legend-item">' + renderStatusBadge('verified') + '</span>' +
        '<span class="legend-item">' + renderStatusBadge('family') + '</span>' +
        '<span class="legend-item">' + renderStatusBadge('hypothesis') + '</span>';
    }

    const printBtn = document.getElementById('print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        openAllGlossaryForPrint();
        window.print();
      });
    }
  }

  /* ---------- 2. Интерактивная карта + offline fallback ---------- */

  const initialMapPoints = mapPoints.filter(function (p) { return p && p.branch === state.activeMapBranch; });
  const mapState = {
    activePointId: initialMapPoints.length ? initialMapPoints[0].id : null,
    leafletMap: null,
    markersLayer: null,
    routesLayer: null,
    markerById: new Map(),
    isFallback: false
  };

  function getFilteredPoints() {
    return mapPoints.filter(function (p) { return p && p.branch === state.activeMapBranch; });
  }

  function getFilteredRoutes() {
    return mapRoutes.filter(function (r) { return r && r.branch === state.activeMapBranch; });
  }

  function buildPopupHtml(point) {
    const color = getBranchColor(point.branch);
    const metaParts = [];
    if (point.region) metaParts.push(escapeHtml(point.region));
    if (point.period) metaParts.push(escapeHtml(point.period));
    const linksHtml = renderExternalLinks(point.links, 'popup-links');

    return (
      '<div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">' +
          '<span class="branch-chip" style="--branch-color:' + escapeHtml(color) + '">' + escapeHtml(getBranchShortName(point.branch)) + '</span>' +
          renderStatusBadge(point.status) +
        '</div>' +
        '<div class="popup-title">' + escapeHtml(point.title) + '</div>' +
        (metaParts.length ? '<div class="popup-meta">' + metaParts.join(' · ') + '</div>' : '') +
        (point.summary ? '<div class="popup-summary">' + escapeHtml(point.summary) + '</div>' : '') +
        linksHtml +
      '</div>'
    );
  }

  function activateMapFallback(container, fallbackEl, shouldRender) {
    if (container) container.hidden = true;
    if (fallbackEl) fallbackEl.hidden = false;
    mapState.isFallback = true;
    if (shouldRender) {
      renderSvgFallback(getFilteredPoints(), getFilteredRoutes());
    }
  }

  function initLeafletMap() {
    const container = document.getElementById('leaflet-map');
    const fallbackEl = document.getElementById('map-fallback');

    if (!container) return false;
    if (typeof window.L === 'undefined') {
      activateMapFallback(container, fallbackEl, false);
      return false;
    }

    try {
      const map = window.L.map(container, {
        scrollWheelZoom: false,
        zoomControl: true
      }).setView([54.5, 58.0], 4);

      if (map.attributionControl && typeof map.attributionControl.setPrefix === 'function') {
        map.attributionControl.setPrefix(false);
      }

      const esriTopo = window.L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          attribution: 'Tiles &copy; Esri'
        }
      );

      esriTopo.addTo(map);

      let tileErrorCount = 0;
      esriTopo.on('tileerror', function () {
        if (mapState.isFallback) return;
        tileErrorCount += 1;
        if (tileErrorCount >= 3) {
          activateMapFallback(container, fallbackEl, true);
        }
      });

      mapState.leafletMap = map;
      mapState.routesLayer = window.L.layerGroup().addTo(map);
      mapState.markersLayer = window.L.layerGroup().addTo(map);
      mapState.isFallback = false;

      if (fallbackEl) fallbackEl.hidden = true;
      container.hidden = false;
      return true;
    } catch (_) {
      activateMapFallback(container, fallbackEl, false);
      return false;
    }
  }

  function renderMapFilters() {
    const filtersEl = document.getElementById('map-filters');
    if (!filtersEl) return;

    filtersEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const isActive = state.activeMapBranch === b.id;
      return '<button type="button" class="pill' + (isActive ? ' is-active' : '') + '"' +
        ' data-branch="' + escapeHtml(b.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '"' +
        ' aria-pressed="' + (isActive ? 'true' : 'false') + '">' +
        '<span class="pill-dot" style="background:' + escapeHtml(color) + '"></span>' +
        escapeHtml(b.shortName || b.name) +
        '</button>';
    }).join('');

    filtersEl.querySelectorAll('[data-branch]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextBranch = btn.getAttribute('data-branch');
        if (!nextBranch || !branchMap.has(nextBranch)) return;
        state.activeMapBranch = nextBranch;
        const visible = getFilteredPoints();
        mapState.activePointId = visible.length ? visible[0].id : null;
        renderMapFilters();
        renderMapContents(true);
      });
    });

    const fitBtn = document.getElementById('map-fit-btn');
    if (fitBtn && !fitBtn.dataset.bound) {
      fitBtn.dataset.bound = '1';
      fitBtn.addEventListener('click', function () {
        fitMapToFiltered();
      });
    }
  }

  function fitMapToFiltered() {
    if (mapState.isFallback || !mapState.leafletMap) return;
    const pts = getFilteredPoints().filter(function (p) { return isValidCoords(p.coords); });
    if (!pts.length) return;
    if (pts.length === 1) {
      mapState.leafletMap.setView(pts[0].coords, 6);
      return;
    }
    const bounds = window.L.latLngBounds(pts.map(function (p) { return p.coords; }));
    mapState.leafletMap.fitBounds(bounds, { padding: [44, 44], maxZoom: 10 });
  }

  function highlightActivePointUi() {
    document.querySelectorAll('.map-point-item').forEach(function (el) {
      const active = el.getAttribute('data-point-id') === mapState.activePointId;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-current', active ? 'true' : 'false');
    });

    mapState.markerById.forEach(function (marker, id) {
      const el = marker.getElement();
      if (!el) return;
      const pin = el.querySelector('.archive-pin');
      if (pin) pin.classList.toggle('is-active', id === mapState.activePointId);
    });
  }

  function selectMapPoint(pointId, shouldFly) {
    const point = pointMap.get(pointId);
    if (!point) return;
    mapState.activePointId = pointId;
    highlightActivePointUi();

    if (mapState.isFallback) {
      renderSvgFallback(getFilteredPoints(), getFilteredRoutes());
      return;
    }

    if (mapState.leafletMap && isValidCoords(point.coords)) {
      const targetZoom = Math.max(mapState.leafletMap.getZoom(), 7);
      if (shouldFly) {
        mapState.leafletMap.flyTo(point.coords, Math.min(targetZoom, 9), { duration: 0.85 });
      }
      const marker = mapState.markerById.get(pointId);
      if (marker) {
        marker.openPopup();
      }
    }
  }

  function renderPointsList(points) {
    const listEl = document.getElementById('map-points-list');
    const countEl = document.getElementById('map-count');
    if (countEl) {
      const n = points.length;
      countEl.textContent = n + ' ' + pluralize(n, 'точка', 'точки', 'точек');
    }
    if (!listEl) return;

    if (!points.length) {
      listEl.innerHTML = '<div class="empty-state">Для выбранного фильтра нет точек.</div>';
      return;
    }

    listEl.innerHTML = points.map(function (pt) {
      const color = getBranchColor(pt.branch);
      const isActive = pt.id === mapState.activePointId;
      const meta = [pt.region, pt.period].filter(Boolean).map(escapeHtml).join(' · ');

      return '<button type="button" role="listitem" class="map-point-item' + (isActive ? ' is-active' : '') + '"' +
        ' data-point-id="' + escapeHtml(pt.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '">' +
        '<div class="map-point-title">' + escapeHtml(pt.title) + '</div>' +
        '<div class="map-point-meta">' +
          renderStatusBadge(pt.status) +
          (meta ? '<span>' + meta + '</span>' : '') +
        '</div>' +
        (pt.summary ? '<div class="map-point-summary">' + escapeHtml(pt.summary) + '</div>' : '') +
        '</button>';
    }).join('');

    listEl.querySelectorAll('.map-point-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-point-id');
        selectMapPoint(id, true);
      });
    });
  }

  function renderSvgFallback(points, routes) {
    const wrap = document.getElementById('map-svg-wrap');
    const detail = document.getElementById('map-fallback-detail');
    if (!wrap) return;

    const validPts = points.filter(function (p) { return isValidCoords(p.coords); });
    const width = 680;
    const height = 310;
    const padX = 56;
    const padY = 44;

    if (!validPts.length) {
      wrap.innerHTML = '<div class="empty-state">Нет точек для отображения.</div>';
      if (detail) detail.innerHTML = '';
      return;
    }

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;

    validPts.forEach(function (p) {
      minLat = Math.min(minLat, p.coords[0]);
      maxLat = Math.max(maxLat, p.coords[0]);
      minLng = Math.min(minLng, p.coords[1]);
      maxLng = Math.max(maxLng, p.coords[1]);
    });

    const spanLat = Math.max(maxLat - minLat, 1.5);
    const spanLng = Math.max(maxLng - minLng, 2.5);

    function project(coords) {
      const x = padX + ((coords[1] - minLng) / spanLng) * (width - padX * 2);
      const y = height - padY - ((coords[0] - minLat) / spanLat) * (height - padY * 2);
      return [x, y];
    }

    const linesSvg = routes.map(function (r) {
      const from = resolveRouteCoords(r.from);
      const to = resolveRouteCoords(r.to);
      if (!from || !to) return '';
      const p1 = project(from);
      const p2 = project(to);
      const color = getBranchColor(r.branch);
      const dash = r.style === 'dashed' ? ' stroke-dasharray="7 6"' : '';
      return '<line x1="' + p1[0].toFixed(1) + '" y1="' + p1[1].toFixed(1) + '"' +
        ' x2="' + p2[0].toFixed(1) + '" y2="' + p2[1].toFixed(1) + '"' +
        ' stroke="' + escapeHtml(color) + '" stroke-width="2.5" stroke-opacity="0.72"' + dash + ' />';
    }).join('');

    const dotsSvg = validPts.map(function (pt) {
      const p = project(pt.coords);
      const color = getBranchColor(pt.branch);
      const active = pt.id === mapState.activePointId;
      const shortTitle = pt.title.length > 22 ? pt.title.slice(0, 20) + '…' : pt.title;
      return '<g class="svg-point" data-svg-point="' + escapeHtml(pt.id) + '" tabindex="0" role="button" aria-label="' + escapeHtml(pt.title) + '">' +
        (active ? '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="13" fill="' + escapeHtml(color) + '" fill-opacity="0.18" />' : '') +
        '<circle class="svg-dot" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (active ? 7.5 : 5.5) + '"' +
        ' fill="' + escapeHtml(color) + '" stroke="#FFFFFF" stroke-width="2" />' +
        '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] - 11).toFixed(1) + '" text-anchor="middle"' +
        ' font-family="Inter, sans-serif" font-size="' + (active ? 11 : 9.5) + '"' +
        ' font-weight="' + (active ? 700 : 500) + '" fill="#23201B">' + escapeHtml(shortTitle) + '</text>' +
        '</g>';
    }).join('');

    wrap.innerHTML =
      '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Схематическая карта маршрутов семьи">' +
        '<rect width="' + width + '" height="' + height + '" fill="#FCF9F4" />' +
        '<g stroke="#ECE5D8" stroke-width="1">' +
          '<line x1="0" y1="78" x2="' + width + '" y2="78" />' +
          '<line x1="0" y1="156" x2="' + width + '" y2="156" />' +
          '<line x1="0" y1="234" x2="' + width + '" y2="234" />' +
          '<line x1="170" y1="0" x2="170" y2="' + height + '" />' +
          '<line x1="340" y1="0" x2="340" y2="' + height + '" />' +
          '<line x1="510" y1="0" x2="510" y2="' + height + '" />' +
        '</g>' +
        linesSvg +
        dotsSvg +
      '</svg>';

    wrap.querySelectorAll('[data-svg-point]').forEach(function (node) {
      const id = node.getAttribute('data-svg-point');
      node.addEventListener('click', function () { selectMapPoint(id, false); });
      node.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectMapPoint(id, false);
        }
      });
    });

    if (detail) {
      const activePt = pointMap.get(mapState.activePointId) || validPts[0];
      detail.innerHTML = buildPopupHtml(activePt);
    }
  }

  function renderMapContents(shouldFit) {
    const points = getFilteredPoints();
    const routes = getFilteredRoutes();
    renderPointsList(points);

    if (mapState.isFallback || !mapState.leafletMap) {
      renderSvgFallback(points, routes);
      return;
    }

    mapState.routesLayer.clearLayers();
    mapState.markersLayer.clearLayers();
    mapState.markerById.clear();

    routes.forEach(function (route) {
      const from = resolveRouteCoords(route.from);
      const to = resolveRouteCoords(route.to);
      if (!from || !to) return;
      const color = getBranchColor(route.branch);
      const polyline = window.L.polyline([from, to], {
        color: color,
        weight: route.style === 'dashed' ? 2.5 : 3.2,
        opacity: route.style === 'dashed' ? 0.72 : 0.85,
        dashArray: route.style === 'dashed' ? '8 8' : null
      });
      if (route.label) {
        polyline.bindTooltip(escapeHtml(route.label), { sticky: true });
      }
      polyline.addTo(mapState.routesLayer);
    });

    points.forEach(function (pt) {
      if (!isValidCoords(pt.coords)) return;
      const color = getBranchColor(pt.branch);
      const isActive = pt.id === mapState.activePointId;
      const icon = window.L.divIcon({
        className: 'archive-pin-wrapper',
        html: '<div class="archive-pin' + (isActive ? ' is-active' : '') + '" style="--branch-color:' + escapeHtml(color) + '"></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
        popupAnchor: [0, -10]
      });

      const marker = window.L.marker(pt.coords, { icon: icon, title: pt.title });
      marker.bindPopup(buildPopupHtml(pt), { maxWidth: 310 });
      marker.on('click', function () {
        mapState.activePointId = pt.id;
        highlightActivePointUi();
      });
      marker.addTo(mapState.markersLayer);
      mapState.markerById.set(pt.id, marker);
    });

    if (shouldFit) {
      fitMapToFiltered();
    }
  }

  /* ---------- 3. История и находки по семи фамильным веткам ---------- */

  function renderBranchTabs() {
    const tabsEl = document.getElementById('branch-tabs');
    const panelsEl = document.getElementById('branch-panels');
    if (!tabsEl || !branches.length) return;

    tabsEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const active = state.activeBranchTab === b.id;
      return '<button type="button" role="tab" class="branch-tab' + (active ? ' is-active' : '') + '"' +
        ' id="branch-tab-' + escapeHtml(b.id) + '"' +
        ' aria-selected="' + (active ? 'true' : 'false') + '"' +
        ' aria-controls="branch-panel-' + escapeHtml(b.id) + '"' +
        ' data-branch="' + escapeHtml(b.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '">' +
        '<span class="branch-tab-dot" aria-hidden="true"></span>' +
        escapeHtml(b.shortName || b.name) +
        '</button>';
    }).join('');

    if (panelsEl) {
      bindTabGroup(tabsEl, panelsEl, 'branch-panel-', function (branchId) {
        state.activeBranchTab = branchId;
      });
    }
  }

  function renderBranchesSection() {
    const panelsEl = document.getElementById('branch-panels');
    if (!panelsEl || !branches.length) return;

    panelsEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const active = state.activeBranchTab === b.id;

      const highlightsHtml = Array.isArray(b.highlights) && b.highlights.length
        ? '<div class="highlights-grid">' + b.highlights.map(function (item) {
            return '<div class="highlight-item"><span class="highlight-mark" aria-hidden="true"></span><span>' + escapeHtml(item) + '</span></div>';
          }).join('') + '</div>'
        : '';

      const timelineHtml = Array.isArray(b.timeline) && b.timeline.length
        ? '<ol class="timeline">' + b.timeline.map(function (ev) {
            return '<li class="timeline-item">' +
              '<span class="timeline-dot" aria-hidden="true"></span>' +
              '<div class="timeline-head">' +
                '<span class="timeline-year">' + escapeHtml(ev.year) + '</span>' +
                renderStatusBadge(ev.status) +
              '</div>' +
              '<div class="timeline-title">' + escapeHtml(ev.title) + '</div>' +
              '<p class="timeline-text">' + escapeHtml(ev.text) + '</p>' +
              '</li>';
          }).join('') + '</ol>'
        : '<p class="timeline-text">События для этой ветки пока дополняются.</p>';

      const st = b.settlementStory;
      const settlementHtml = st
        ? '<article class="card panel-block settlement-card">' +
            '<h4 class="block-title">' + escapeHtml(st.title || 'Как заселялись эти места') + '</h4>' +
            (Array.isArray(st.paragraphs) ? st.paragraphs.map(function (p) {
              return '<p>' + escapeHtml(p) + '</p>';
            }).join('') : '') +
            (Array.isArray(st.places) && st.places.length
              ? '<div class="places-list">' + st.places.map(function (pl) {
                  return '<div class="place-item">' +
                    '<div class="place-head">' +
                      '<span class="place-name">' + escapeHtml(pl.name) + '</span>' +
                      renderStatusBadge(pl.status) +
                    '</div>' +
                    (pl.period ? '<div class="place-period">' + escapeHtml(pl.period) + '</div>' : '') +
                    (pl.note ? '<p class="place-note">' + escapeHtml(pl.note) + '</p>' : '') +
                    '</div>';
                }).join('') + '</div>'
              : '') +
          '</article>'
        : '';

      const et = b.etymology;
      const etymologyHtml = et
        ? '<article class="card panel-block etymology-card" id="etymology-' + escapeHtml(b.id) + '">' +
            '<div class="etymology-head">' +
              '<div class="etymology-header-row">' +
                (et.badge ? '<span class="etymology-badge">' + escapeHtml(et.badge) + '</span>' : '<span></span>') +
                '<button type="button" class="etymology-share-btn" data-share-hash="etymology-' + escapeHtml(b.id) + '">Скопировать ссылку</button>' +
              '</div>' +
              '<h4 class="block-title">' + escapeHtml(et.title || 'Происхождение и этимология фамилии') + '</h4>' +
            '</div>' +
            (Array.isArray(et.lead) && et.lead.length
              ? '<div class="etymology-lead">' + et.lead.map(function (p) {
                  return '<p>' + escapeHtml(p) + '</p>';
                }).join('') + '</div>'
              : '') +
            (et.structure
              ? '<div class="etymology-structure">' +
                  '<div class="etymology-structure-main">' +
                    (et.structure.heading ? '<h5 class="etymology-subheading">' + escapeHtml(et.structure.heading) + '</h5>' : '') +
                    (Array.isArray(et.structure.paragraphs) ? et.structure.paragraphs.map(function (p) {
                      return '<p>' + escapeHtml(p) + '</p>';
                    }).join('') : '') +
                  '</div>' +
                  (et.structure.mythNote
                    ? '<aside class="etymology-myth">' +
                        '<div class="etymology-myth-label">Что стоит отбросить сразу</div>' +
                        '<p>' + escapeHtml(et.structure.mythNote) + '</p>' +
                      '</aside>'
                    : '') +
                '</div>'
              : '') +
            (Array.isArray(et.versions) && et.versions.length
              ? '<div class="etymology-section">' +
                  (et.versionsHeading ? '<h5 class="etymology-subheading">' + escapeHtml(et.versionsHeading) + '</h5>' : '') +
                  '<div class="etymology-versions">' + et.versions.map(function (v) {
                    return '<div class="etymology-version-card">' +
                      '<div class="etymology-version-num">' + escapeHtml(v.num || '') + '</div>' +
                      '<div class="etymology-version-title">' + escapeHtml(v.title || '') + '</div>' +
                      (v.subtitle ? '<div class="etymology-version-subtitle">' + escapeHtml(v.subtitle) + '</div>' : '') +
                      '<p class="etymology-version-text">' + escapeHtml(v.text || '') + '</p>' +
                    '</div>';
                  }).join('') + '</div>' +
                '</div>'
              : '') +
            (et.ethnicity
              ? '<div class="etymology-section etymology-ethnicity">' +
                  (et.ethnicity.heading ? '<h5 class="etymology-subheading">' + escapeHtml(et.ethnicity.heading) + '</h5>' : '') +
                  (et.ethnicity.intro ? '<p class="etymology-intro">' + escapeHtml(et.ethnicity.intro) + '</p>' : '') +
                  (Array.isArray(et.ethnicity.records) && et.ethnicity.records.length
                    ? '<div class="etymology-records">' + et.ethnicity.records.map(function (rec) {
                        return '<div class="etymology-record-card">' +
                          '<div class="etymology-record-year">' + escapeHtml(rec.year || '') + '</div>' +
                          (rec.place ? '<div class="etymology-record-place">' + escapeHtml(rec.place) + '</div>' : '') +
                          '<p class="etymology-record-text">' + escapeHtml(rec.text || '') + '</p>' +
                        '</div>';
                      }).join('') + '</div>'
                    : '') +
                  (et.ethnicity.conclusion
                    ? '<div class="etymology-conclusion"><p>' + escapeHtml(et.ethnicity.conclusion) + '</p></div>'
                    : '') +
                '</div>'
              : '') +
          '</article>'
        : '';

      const mysteriesHtml = Array.isArray(b.openMysteries) && b.openMysteries.length
        ? '<article class="card panel-block mysteries-card">' +
            '<h4 class="block-title">Открытые загадки</h4>' +
            '<div class="mystery-list">' + b.openMysteries.map(function (m) {
              return '<div class="mystery-item">' +
                '<div class="mystery-head">' +
                  '<span class="mystery-title">' + escapeHtml(m.title) + '</span>' +
                  renderStatusBadge(m.status) +
                '</div>' +
                '<p class="mystery-text">' + escapeHtml(m.text) + '</p>' +
                '</div>';
            }).join('') + '</div>' +
          '</article>'
        : '';

      const bodyHtml = etymologyHtml
        ? '<div class="branch-columns">' +
            '<article class="card panel-block">' +
              '<h4 class="block-title">Хронология и ключевые вехи</h4>' +
              timelineHtml +
            '</article>' +
            '<div class="side-stack">' +
              settlementHtml +
            '</div>' +
          '</div>' +
          etymologyHtml +
          mysteriesHtml
        : '<div class="branch-columns">' +
            '<article class="card panel-block">' +
              '<h4 class="block-title">Хронология и ключевые вехи</h4>' +
              timelineHtml +
            '</article>' +
            '<div class="side-stack">' +
              settlementHtml +
              mysteriesHtml +
            '</div>' +
          '</div>';

      return '<div class="branch-panel" role="tabpanel"' +
        ' id="branch-panel-' + escapeHtml(b.id) + '"' +
        ' aria-labelledby="branch-tab-' + escapeHtml(b.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '"' +
        (active ? '' : ' hidden') + '>' +
        '<div class="branch-panel-inner">' +
          '<article class="card branch-hero">' +
            (b.routeSummary ? '<div class="branch-route-badge">' + escapeHtml(b.routeSummary) + '</div>' : '') +
            '<h3 class="branch-title">' + escapeHtml(b.name) + '</h3>' +
            (b.intro ? '<p class="branch-intro">' + escapeHtml(b.intro) + '</p>' : '') +
            highlightsHtml +
          '</article>' +
          bodyHtml +
        '</div>' +
      '</div>';
    }).join('');

    renderBranchTabs();
  }

  function bindTabGroup(tabsEl, panelsEl, panelPrefix, onSelect) {
    const tabs = tabsEl.querySelectorAll('[data-branch]');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        const targetId = tab.getAttribute('data-branch');
        if (!targetId) return;
        if (typeof onSelect === 'function') onSelect(targetId);
        tabs.forEach(function (t) {
          const isActive = t === tab;
          t.classList.toggle('is-active', isActive);
          t.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
        panelsEl.querySelectorAll('[role="tabpanel"]').forEach(function (panel) {
          panel.hidden = panel.id !== panelPrefix + targetId;
        });
      });
    });
  }

  /* ---------- 4. Поколенческое древо и модальное окно ---------- */

  const peopleById = new Map();
  let lastFocusedEl = null;

  function renderTreeTabs() {
    const tabsEl = document.getElementById('tree-tabs');
    const panelsEl = document.getElementById('tree-panels');
    if (!tabsEl || !branches.length) return;

    tabsEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const active = state.activeTreeBranch === b.id;
      return '<button type="button" role="tab" class="branch-tab' + (active ? ' is-active' : '') + '"' +
        ' id="tree-tab-' + escapeHtml(b.id) + '"' +
        ' aria-selected="' + (active ? 'true' : 'false') + '"' +
        ' aria-controls="tree-panel-' + escapeHtml(b.id) + '"' +
        ' data-branch="' + escapeHtml(b.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '">' +
        '<span class="branch-tab-dot" aria-hidden="true"></span>' +
        escapeHtml(b.shortName || b.name) +
        '</button>';
    }).join('');

    if (panelsEl) {
      bindTabGroup(tabsEl, panelsEl, 'tree-panel-', function (branchId) {
        state.activeTreeBranch = branchId;
      });
    }
  }

  function renderTreeSection() {
    const panelsEl = document.getElementById('tree-panels');
    if (!panelsEl || !branches.length) return;

    panelsEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const active = state.activeTreeBranch === b.id;
      const bTree = treeData[b.id] || {};
      const gens = Array.isArray(bTree.generations) ? bTree.generations : [];

      const gensHtml = gens.map(function (gen, gIdx) {
        const people = Array.isArray(gen.people) ? gen.people : [];
        const peopleHtml = people.map(function (person) {
          if (!person) return '';
          const key = b.id + '::' + (person.id || person.name);
          peopleById.set(key, { branchId: b.id, person: person });

          return '<button type="button" class="person-card" data-person-key="' + escapeHtml(key) + '">' +
            '<div class="person-name">' + escapeHtml(person.name) + '</div>' +
            (person.years ? '<div class="person-years">' + escapeHtml(person.years) + '</div>' : '') +
            (person.role ? '<div class="person-role">' + escapeHtml(person.role) + '</div>' : '') +
            (person.place ? '<div class="person-place">' + escapeHtml(person.place) + '</div>' : '') +
            '<div class="person-card-footer">' +
              renderStatusBadge(person.status) +
              '<span class="person-more">Подробнее →</span>' +
            '</div>' +
          '</button>';
        }).join('');

        return (gIdx > 0 ? '<div class="generation-connector" aria-hidden="true">↓</div>' : '') +
          '<div class="generation-row">' +
            '<div class="generation-label">' + escapeHtml(gen.label) + '</div>' +
            '<div class="generation-people">' + peopleHtml + '</div>' +
          '</div>';
      }).join('');

      return '<div class="tree-panel" role="tabpanel"' +
        ' id="tree-panel-' + escapeHtml(b.id) + '"' +
        ' aria-labelledby="tree-tab-' + escapeHtml(b.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '"' +
        (active ? '' : ' hidden') + '>' +
        '<h3 class="tree-branch-heading">' + escapeHtml(b.name) + '</h3>' +
        (bTree.note ? '<div class="tree-note">' + escapeHtml(bTree.note) + '</div>' : '') +
        '<div class="generations-stack">' + gensHtml + '</div>' +
      '</div>';
    }).join('');

    renderTreeTabs();

    panelsEl.querySelectorAll('[data-person-key]').forEach(function (card) {
      card.addEventListener('click', function () {
        const key = card.getAttribute('data-person-key');
        const entry = peopleById.get(key);
        if (entry) {
          lastFocusedEl = card;
          openPersonModal(entry.branchId, entry.person);
        }
      });
    });
  }

  function openPersonModal(branchId, person) {
    const modal = document.getElementById('person-modal');
    if (!modal) return;

    const color = getBranchColor(branchId);
    const header = document.getElementById('modal-header');
    const badgesEl = document.getElementById('modal-badges');
    const nameEl = document.getElementById('modal-person-name');
    const yearsEl = document.getElementById('modal-person-years');
    const metaEl = document.getElementById('modal-meta');
    const detailsEl = document.getElementById('modal-details');
    const linksWrap = document.getElementById('modal-links-wrap');
    const linksList = document.getElementById('modal-links');

    if (header) header.style.setProperty('--branch-color', color);
    if (badgesEl) {
      badgesEl.innerHTML = renderBranchChip(branchId) + renderStatusBadge(person.status);
    }
    if (nameEl) nameEl.textContent = person.name || 'Без имени';
    if (yearsEl) {
      yearsEl.textContent = person.years || '';
      yearsEl.style.color = color;
    }

    if (metaEl) {
      const metaItems = [];
      if (person.role) {
        metaItems.push('<div><dt>Кем приходится</dt><dd>' + escapeHtml(person.role) + '</dd></div>');
      }
      if (person.place) {
        metaItems.push('<div><dt>Места жизни</dt><dd>' + escapeHtml(person.place) + '</dd></div>');
      }
      metaEl.innerHTML = metaItems.join('');
      metaEl.hidden = metaItems.length === 0;
    }

    if (detailsEl) {
      detailsEl.textContent = person.details || 'Подробное описание пока дополняется.';
    }

    if (linksWrap && linksList) {
      const validLinks = Array.isArray(person.links)
        ? person.links.filter(function (l) { return l && safeUrl(l.url); })
        : [];
      if (validLinks.length) {
        linksList.innerHTML = validLinks.map(function (l) {
          const href = safeUrl(l.url);
          return '<li><a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' +
            escapeHtml(l.label || href) + ' <span aria-hidden="true">↗</span></a></li>';
        }).join('');
        linksWrap.hidden = false;
      } else {
        linksList.innerHTML = '';
        linksWrap.hidden = true;
      }
    }

    modal.hidden = false;
    document.body.classList.add('modal-open');

    const closeBtn = modal.querySelector('.modal-close');
    if (closeBtn) closeBtn.focus();
  }

  function closePersonModal() {
    const modal = document.getElementById('person-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  function bindModalEvents() {
    const modal = document.getElementById('person-modal');
    if (!modal) return;
    modal.querySelectorAll('[data-modal-close]').forEach(function (el) {
      el.addEventListener('click', closePersonModal);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) {
        closePersonModal();
      }
    });
  }

  /* ---------- 5. Ссылки на архивы ---------- */

  const linksState = {
    query: ''
  };

  function renderLinksFilters() {
    const filtersEl = document.getElementById('links-filters');
    if (!filtersEl) return;

    filtersEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const isActive = state.activeLinksBranch === b.id;
      return '<button type="button" class="pill' + (isActive ? ' is-active' : '') + '"' +
        ' data-branch="' + escapeHtml(b.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '"' +
        ' aria-pressed="' + (isActive ? 'true' : 'false') + '">' +
        '<span class="pill-dot" style="background:' + escapeHtml(color) + '"></span>' +
        escapeHtml(b.shortName || b.name) +
        '</button>';
    }).join('');

    filtersEl.querySelectorAll('[data-branch]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextBranch = btn.getAttribute('data-branch');
        if (!nextBranch || !branchMap.has(nextBranch)) return;
        state.activeLinksBranch = nextBranch;
        renderLinksFilters();
        renderLinksGrid();
      });
    });

    const searchEl = document.getElementById('links-search');
    if (searchEl && !searchEl.dataset.bound) {
      searchEl.dataset.bound = '1';
      searchEl.addEventListener('input', function () {
        linksState.query = searchEl.value.trim().toLowerCase();
        renderLinksGrid();
      });
    }
  }

  function renderLinksGrid() {
    const gridEl = document.getElementById('links-grid');
    const countEl = document.getElementById('links-count');
    if (!gridEl) return;

    const filtered = archiveLinks.filter(function (item) {
      if (!item) return false;
      if (item.branch !== state.activeLinksBranch) return false;
      if (linksState.query) {
        const hay = [
          item.title,
          item.desc,
          item.category,
          getBranchShortName(item.branch)
        ].filter(Boolean).join(' ').toLowerCase();
        if (hay.indexOf(linksState.query) === -1) return false;
      }
      return true;
    });

    if (countEl) {
      const n = filtered.length;
      countEl.textContent = 'Найдено: ' + n + ' ' + pluralize(n, 'ссылка', 'ссылки', 'ссылок');
    }

    if (!filtered.length) {
      gridEl.innerHTML =
        '<div class="card empty-state">' +
          '<p>' + (linksState.query ? 'По вашему запросу в этой ветке ничего не найдено.' : 'Для выбранной ветки ссылки пока дополняются.') + '</p>' +
          (linksState.query ? '<button type="button" class="btn btn-outline btn-sm" id="links-reset-btn">Сбросить поиск</button>' : '') +
        '</div>';
      const resetBtn = document.getElementById('links-reset-btn');
      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          linksState.query = '';
          const searchEl = document.getElementById('links-search');
          if (searchEl) searchEl.value = '';
          renderLinksGrid();
        });
      }
      return;
    }

    gridEl.innerHTML = filtered.map(function (item) {
      const color = getBranchColor(item.branch);
      const href = safeUrl(item.url);
      const titleHtml = href
        ? '<a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(item.title) + '</a>'
        : escapeHtml(item.title);
      const actionHtml = href
        ? '<a class="link-action" href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">Открыть источник <span aria-hidden="true">↗</span></a>'
        : '';

      return '<article class="card link-card" style="--branch-color:' + escapeHtml(color) + '">' +
        '<div class="link-card-head">' +
          renderBranchChip(item.branch) +
          (item.category ? '<span class="link-category">' + escapeHtml(item.category) + '</span>' : '') +
        '</div>' +
        '<h3 class="link-title">' + titleHtml + '</h3>' +
        (item.desc ? '<p class="link-desc">' + escapeHtml(item.desc) + '</p>' : '') +
        actionHtml +
      '</article>';
    }).join('');
  }

  /* ---------- 6. Вопросы для родных ---------- */

  function renderQuestionsTabs() {
    const tabsEl = document.getElementById('questions-tabs');
    const gridEl = document.getElementById('questions-grid');
    if (!tabsEl || !branches.length) return;

    tabsEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const active = state.activeQuestionsBranch === b.id;
      return '<button type="button" role="tab" class="pill' + (active ? ' is-active' : '') + '"' +
        ' id="questions-tab-' + escapeHtml(b.id) + '"' +
        ' aria-selected="' + (active ? 'true' : 'false') + '"' +
        ' aria-controls="questions-panel-' + escapeHtml(b.id) + '"' +
        ' data-branch="' + escapeHtml(b.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '">' +
        '<span class="pill-dot" style="background:' + escapeHtml(color) + '"></span>' +
        escapeHtml(b.shortName || b.name) +
        '</button>';
    }).join('');

    if (gridEl) {
      bindTabGroup(tabsEl, gridEl, 'questions-panel-', function (branchId) {
        state.activeQuestionsBranch = branchId;
      });
    }
  }

  function renderQuestions() {
    const gridEl = document.getElementById('questions-grid');
    if (!gridEl || !branches.length) return;

    gridEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const active = state.activeQuestionsBranch === b.id;
      const branchQuestions = familyQuestions.filter(function (q) {
        return q && q.branch === b.id;
      });

      const cardsHtml = branchQuestions.length
        ? branchQuestions.map(function (q) {
            return '<article class="card question-card" style="--branch-color:' + escapeHtml(color) + '">' +
              renderBranchChip(q.branch) +
              '<h3 class="question-title">' + escapeHtml(q.title) + '</h3>' +
              '<p class="question-text">' + escapeHtml(q.text) + '</p>' +
            '</article>';
          }).join('')
        : '<div class="card empty-state"><p>Вопросы для этой ветки пока дополняются.</p></div>';

      return '<div class="questions-panel" role="tabpanel"' +
        ' id="questions-panel-' + escapeHtml(b.id) + '"' +
        ' aria-labelledby="questions-tab-' + escapeHtml(b.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '"' +
        (active ? '' : ' hidden') + '>' +
        '<h3 class="questions-branch-heading">' + escapeHtml(b.name) + '</h3>' +
        '<div class="questions-panel-inner">' + cardsHtml + '</div>' +
      '</div>';
    }).join('');
  }

  function renderQuestionsSection() {
    renderQuestionsTabs();
    renderQuestions();
  }

  /* ---------- 7. Словарь сокращений ---------- */

  function openAllGlossaryForPrint() {
    document.querySelectorAll('#glossary-grid details').forEach(function (d) {
      d.open = true;
    });
    updateGlossaryToggleLabel();
  }

  function updateGlossaryToggleLabel() {
    const btn = document.getElementById('glossary-toggle-all');
    if (!btn) return;
    const all = Array.prototype.slice.call(document.querySelectorAll('#glossary-grid details'));
    const allOpen = all.length > 0 && all.every(function (d) { return d.open; });
    btn.textContent = allOpen ? 'Свернуть все' : 'Раскрыть все';
  }

  function renderGlossarySection() {
    const gridEl = document.getElementById('glossary-grid');
    const toggleBtn = document.getElementById('glossary-toggle-all');
    if (!gridEl) return;

    gridEl.innerHTML = glossary.map(function (item) {
      if (!item) return '';
      return '<details class="glossary-item">' +
        '<summary>' +
          '<span class="glossary-abbr">' + escapeHtml(item.abbr) + '</span>' +
          '<span class="glossary-plus" aria-hidden="true">+</span>' +
        '</summary>' +
        '<div class="glossary-desc">' + escapeHtml(item.desc) + '</div>' +
      '</details>';
    }).join('');

    gridEl.querySelectorAll('details').forEach(function (d) {
      d.addEventListener('toggle', updateGlossaryToggleLabel);
    });

    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        const all = Array.prototype.slice.call(gridEl.querySelectorAll('details'));
        const shouldOpen = !all.every(function (d) { return d.open; });
        all.forEach(function (d) { d.open = shouldOpen; });
        updateGlossaryToggleLabel();
      });
    }

    window.addEventListener('beforeprint', openAllGlossaryForPrint);
  }

  /* ---------- Подсветка активного пункта навигации ---------- */

  function initActiveNavObserver() {
    const navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-links a'));
    if (!navLinks.length || typeof IntersectionObserver === 'undefined') return;

    const sectionById = new Map();
    navLinks.forEach(function (a) {
      const href = a.getAttribute('href') || '';
      if (href.startsWith('#')) {
        const sec = document.querySelector(href);
        if (sec) sectionById.set(sec.id, a);
      }
    });

    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        const activeLink = sectionById.get(entry.target.id);
        if (!activeLink) return;
        navLinks.forEach(function (a) {
          a.classList.toggle('is-active', a === activeLink);
        });
      });
    }, { rootMargin: '-25% 0px -60% 0px', threshold: 0 });

    sectionById.forEach(function (_, id) {
      const sec = document.getElementById(id);
      if (sec) observer.observe(sec);
    });
  }

  function pluralize(n, one, few, many) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function selectBranchTab(branchId) {
    if (!branchId || !branchMap.has(branchId)) return false;
    state.activeBranchTab = branchId;
    const tabsEl = document.getElementById('branch-tabs');
    const panelsEl = document.getElementById('branch-panels');
    if (tabsEl) {
      tabsEl.querySelectorAll('[data-branch]').forEach(function (t) {
        const isActive = t.getAttribute('data-branch') === branchId;
        t.classList.toggle('is-active', isActive);
        t.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
    }
    if (panelsEl) {
      panelsEl.querySelectorAll('[role="tabpanel"]').forEach(function (panel) {
        panel.hidden = panel.id !== 'branch-panel-' + branchId;
      });
    }
    return true;
  }

  function fallbackCopyText(text) {
    return new Promise(function (resolve, reject) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (ok) resolve();
        else reject(new Error('execCommand copy failed'));
      } catch (err) {
        reject(err);
      }
    });
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(function () {
        return fallbackCopyText(text);
      });
    }
    return fallbackCopyText(text);
  }

  function bindShareButtons() {
    const panelsEl = document.getElementById('branch-panels');
    if (!panelsEl || panelsEl.dataset.shareBound) return;
    panelsEl.dataset.shareBound = '1';

    panelsEl.addEventListener('click', function (e) {
      const btn = e.target.closest('.etymology-share-btn');
      if (!btn) return;
      const hash = btn.getAttribute('data-share-hash');
      if (!hash) return;

      const base = window.location.href.split('#')[0].split('?')[0];
      const url = base + '#' + hash;

      if (window.history && typeof window.history.replaceState === 'function') {
        try {
          window.history.replaceState(null, '', '#' + hash);
        } catch (_) {
          // ignore on restricted origins
        }
      }

      const defaultLabel = btn.dataset.defaultLabel || btn.textContent;
      btn.dataset.defaultLabel = defaultLabel;

      copyTextToClipboard(url).then(function () {
        btn.textContent = 'Ссылка скопирована ✓';
        btn.classList.add('is-copied');
        clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(function () {
          btn.textContent = defaultLabel;
          btn.classList.remove('is-copied');
        }, 2000);
      }).catch(function () {
        btn.textContent = defaultLabel;
        btn.classList.remove('is-copied');
      });
    });
  }

  function applyUrlAnchor() {
    const rawHash = (window.location.hash || '').replace(/^#/, '').trim();
    if (!rawHash) return;

    if (rawHash.indexOf('etymology-') === 0) {
      const branchId = rawHash.slice('etymology-'.length);
      if (branchMap.has(branchId)) {
        selectBranchTab(branchId);
        setTimeout(function () {
          const target = document.getElementById(rawHash);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 80);
      }
      return;
    }

    if (rawHash.indexOf('branch-') === 0) {
      const branchId = rawHash.slice('branch-'.length);
      if (branchMap.has(branchId)) {
        selectBranchTab(branchId);
        setTimeout(function () {
          const target = document.getElementById('branches-section');
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 80);
      }
    }
  }

  /* ---------- Запуск ---------- */

  renderHero();
  initLeafletMap();
  renderMapFilters();
  renderMapContents(true);
  renderBranchesSection();
  bindShareButtons();
  renderTreeSection();
  bindModalEvents();
  renderLinksFilters();
  renderLinksGrid();
  renderQuestionsSection();
  renderGlossarySection();
  initActiveNavObserver();
  applyUrlAnchor();
  window.addEventListener('hashchange', applyUrlAnchor);
})();
