/* ==========================================================
   Семейный архивный альбом — интерактивная логика (UTF-8)
   Контракт данных: window.FAMILY_ARCHIVE_DATA
   ========================================================== */
(function () {
  'use strict';

  const FALLBACK_BRANCH_COLOR = '#6B6257';
  const MEDIA_VERSION = '20261222-24';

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
  const treeData = data.tree && typeof data.tree === 'object' ? data.tree : {};
  const archiveLinks = Array.isArray(data.links) ? data.links : [];
  const glossary = Array.isArray(data.glossary) ? data.glossary : [];
  const familyQuestions = Array.isArray(data.familyQuestions) ? data.familyQuestions : [];
  const placeProfiles = data.placeProfiles && typeof data.placeProfiles === 'object' ? data.placeProfiles : {};
  const statusLabels = Object.assign({}, DEFAULT_STATUS_LABELS, data.statusLabels || {});

  const branchMap = new Map();
  branches.forEach(function (b) {
    if (b && b.id) branchMap.set(b.id, b);
  });

  const defaultBranchId = branches.length && branches[0] && branches[0].id ? branches[0].id : '';
  const state = {
    activeBranch: defaultBranchId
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

  function safeLocalImg(src) {
    if (typeof src !== 'string') return '';
    const trimmed = src.trim();
    if (!trimmed) return '';
    if (!trimmed.startsWith('img/')) return '';
    if (trimmed.startsWith('/') || trimmed.startsWith('img//')) return '';
    if (trimmed.indexOf('\\') !== -1 || trimmed.indexOf('..') !== -1) return '';
    if (trimmed.indexOf(':') !== -1 || trimmed.indexOf('?') !== -1 || trimmed.indexOf('#') !== -1) return '';
    if (/[\u0000-\u001F\u007F<>"']/.test(trimmed)) return '';
    if (trimmed.indexOf('//') !== -1) return '';
    return trimmed;
  }

  function withMediaVersion(safeSrc) {
    return safeSrc ? safeSrc + '?v=' + MEDIA_VERSION : '';
  }

  function getInitials(name) {
    if (!name || typeof name !== 'string') return '?';
    const raw = name.trim();
    if (!raw) return '?';

    // Убираем пояснения в скобках (например, девичью фамилию) при определении типа карточки
    const withoutParens = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    const base = withoutParens || raw;

    // Проверка на групповую карточку (перечисление через запятую или союз «и»)
    if (base.indexOf(', ') !== -1 || /\s+и\s+/i.test(base)) {
      const parts = base
        .split(/(?:\s*,\s*|\s+и\s+)/i)
        .map(function (s) { return s.trim(); })
        .filter(Boolean);
      const count = parts.length;
      if (count >= 3 && count <= 9) {
        return String(count);
      }
      return '2+';
    }

    // Если явно указано число в названии группы (напр. «3 дочери», «Четверо детей»)
    const digitMatch = base.match(/\b([2-9])\b/);
    if (digitMatch && /(?:дет|брат|сест|сын|доч|потом|родствен|супруг)/i.test(base)) {
      return digitMatch[1];
    }

    const words = base
      .replace(/[«»"'—–.,:;!?/\\]+/g, ' ')
      .split(/\s+/)
      .filter(function (w) { return /[A-Za-zА-Яа-яЁё]/.test(w); });

    if (!words.length) return '?';

    function firstLetter(word) {
      const m = word.match(/[A-Za-zА-Яа-яЁё]/);
      return m ? m[0].toUpperCase() : '';
    }

    if (words.length === 1) {
      return firstLetter(words[0]) || '?';
    }

    // В русском ФИО («Фамилия Имя Отчество») берём Имя + Фамилию
    const first = firstLetter(words[1]);
    const second = firstLetter(words[0]);
    const pair = (first + second).trim();
    return pair || firstLetter(words[0]) || '?';
  }

  function createInitialsNode(name) {
    const span = document.createElement('span');
    span.className = 'tree-avatar-initials';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = getInitials(name);
    return span;
  }

  function makeAvatarEl(person, branchColor, sizeClass, onImgLoad) {
    const wrap = document.createElement('div');
    wrap.className = 'tree-avatar' + (sizeClass ? ' ' + sizeClass : '');
    wrap.style.setProperty('--branch-color', branchColor || FALLBACK_BRANCH_COLOR);

    const safeSrc = person ? safeLocalImg(person.photo) : '';
    if (!safeSrc) {
      wrap.appendChild(createInitialsNode(person && person.name));
      return wrap;
    }

    const img = document.createElement('img');
    img.src = withMediaVersion(safeSrc);
    img.alt = person && person.name ? String(person.name) : 'Портрет';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', function () {
      if (img.parentNode === wrap) {
        wrap.innerHTML = '';
        wrap.appendChild(createInitialsNode(person && person.name));
      }
      if (typeof onImgLoad === 'function') onImgLoad();
    });
    if (typeof onImgLoad === 'function') {
      img.addEventListener('load', onImgLoad);
    }
    wrap.appendChild(img);
    return wrap;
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

  /* ---------- Единый глобальный переключатель рода ---------- */

  function updateActiveBranchIndicator(el, branchId) {
    if (!el) return;
    const branch = branchMap.get(branchId);
    const color = getBranchColor(branchId);
    const label = branch ? (branch.name || branch.shortName || branchId) : getBranchShortName(branchId);
    el.style.setProperty('--branch-color', color);
    el.textContent = '';

    const dot = document.createElement('span');
    dot.className = 'active-branch-dot';
    dot.setAttribute('aria-hidden', 'true');
    el.appendChild(dot);

    const text = document.createElement('span');
    text.textContent = label;
    el.appendChild(text);
  }

  function renderGlobalBranchTabs() {
    const tabsEl = document.getElementById('global-branch-tabs');
    if (!tabsEl || !branches.length) return;

    tabsEl.innerHTML = '';
    branches.forEach(function (b) {
      const color = getBranchColor(b.id);
      const isActive = state.activeBranch === b.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.className = 'global-branch-tab' + (isActive ? ' is-active' : '');
      btn.id = 'global-branch-tab-' + b.id;
      btn.setAttribute('data-branch', b.id);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      btn.setAttribute('aria-controls', 'tree-panel-' + b.id);
      btn.style.setProperty('--branch-color', color);

      const dot = document.createElement('span');
      dot.className = 'global-branch-dot';
      dot.setAttribute('aria-hidden', 'true');
      btn.appendChild(dot);

      btn.appendChild(document.createTextNode(b.shortName || b.name || b.id));
      btn.addEventListener('click', function () {
        selectGlobalBranch(b.id);
      });
      tabsEl.appendChild(btn);
    });
  }

  function selectGlobalBranch(branchId) {
    const nextBranch = branchId && branchMap.has(branchId) ? branchId : defaultBranchId;
    if (!nextBranch) return false;
    state.activeBranch = nextBranch;

    const activeColor = getBranchColor(nextBranch);
    document.documentElement.style.setProperty('--active-branch-color', activeColor);

    const tabsEl = document.getElementById('global-branch-tabs');
    if (tabsEl) {
      let activeTab = null;
      tabsEl.querySelectorAll('[data-branch]').forEach(function (tab) {
        const isActive = tab.getAttribute('data-branch') === nextBranch;
        tab.classList.toggle('is-active', isActive);
        tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
        if (isActive) activeTab = tab;
      });
      if (activeTab && tabsEl.scrollWidth > tabsEl.clientWidth && typeof activeTab.scrollIntoView === 'function') {
        activeTab.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      }
    }

    updateActiveBranchIndicator(document.getElementById('map-active-branch'), nextBranch);
    updateActiveBranchIndicator(document.getElementById('links-active-branch'), nextBranch);

    const treePanelsEl = document.getElementById('tree-panels');
    if (treePanelsEl) {
      let activeTreePanel = null;
      treePanelsEl.querySelectorAll('[role="tabpanel"]').forEach(function (panel) {
        const isActive = panel.id === 'tree-panel-' + nextBranch;
        panel.hidden = !isActive;
        if (isActive) activeTreePanel = panel;
      });
      if (activeTreePanel) {
        scheduleDrawTreeLines(activeTreePanel);
      }
    }

    const branchPanelsEl = document.getElementById('branch-panels');
    if (branchPanelsEl) {
      branchPanelsEl.querySelectorAll('[role="tabpanel"]').forEach(function (panel) {
        panel.hidden = panel.id !== 'branch-panel-' + nextBranch;
      });
    }

    mapState.activePointId = null;
    if (mapState.leafletMap && !mapState.isFallback && typeof mapState.leafletMap.invalidateSize === 'function') {
      mapState.leafletMap.invalidateSize();
    }
    renderMapContents(true);

    renderLinksGrid();

    const questionsGridEl = document.getElementById('questions-grid');
    if (questionsGridEl) {
      questionsGridEl.querySelectorAll('[role="tabpanel"]').forEach(function (panel) {
        panel.hidden = panel.id !== 'questions-panel-' + nextBranch;
      });
    }

    return true;
  }

  /* ---------- 2. Интерактивная карта + offline fallback ---------- */

  const mapState = {
    activePointId: null,
    leafletMap: null,
    markersLayer: null,
    markerById: new Map(),
    isFallback: false
  };

  function getFilteredPoints() {
    return mapPoints.filter(function (p) { return p && p.branch === state.activeBranch; });
  }

  function buildFlagSvg(color, isActive) {
    const safeColor = escapeHtml(color || FALLBACK_BRANCH_COLOR);
    return (
      '<svg class="map-flag-svg" viewBox="0 0 30 34" width="30" height="34" aria-hidden="true" focusable="false">' +
        '<ellipse class="map-flag-ground" cx="5.5" cy="31.5" rx="' + (isActive ? '4.8' : '3.6') + '" ry="' + (isActive ? '2.1' : '1.6') + '" />' +
        '<path d="M5.5 31.5V4.5" fill="none" stroke="#FFFFFF" stroke-width="4.4" stroke-linecap="round" />' +
        '<path d="M6.5 5.2L26.8 6.8L22.2 12.6L26.8 18.4L6.5 19.6Z" fill="' + safeColor + '" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round" />' +
        '<path d="M7.6 6.3L24.7 7.6L21.1 12.3L7.6 12.3Z" fill="rgba(255,255,255,0.18)" />' +
        '<path d="M5.5 31.5V4.5" fill="none" stroke="#3A3127" stroke-width="2.3" stroke-linecap="round" />' +
        '<circle cx="5.5" cy="4" r="2.3" fill="#FAF7F2" stroke="#3A3127" stroke-width="1.4" />' +
        '<circle cx="5.5" cy="31.5" r="1.9" fill="' + safeColor + '" stroke="#FFFFFF" stroke-width="1.1" />' +
      '</svg>'
    );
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
      renderSvgFallback(getFilteredPoints());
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

  function bindMapControls() {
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
      const active = id === mapState.activePointId;
      if (typeof marker.setZIndexOffset === 'function') {
        marker.setZIndexOffset(active ? 1000 : 0);
      }
      const el = marker.getElement();
      if (!el) return;
      const flag = el.querySelector('.map-flag-icon');
      if (flag) flag.classList.toggle('is-active', active);
    });
  }

  function selectMapPoint(pointId, shouldFly) {
    const point = pointMap.get(pointId);
    if (!point) return;
    mapState.activePointId = pointId;
    highlightActivePointUi();

    if (mapState.isFallback) {
      renderSvgFallback(getFilteredPoints());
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

  function renderSvgFallback(points) {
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

    const flagsSvg = validPts.map(function (pt) {
      const p = project(pt.coords);
      const color = getBranchColor(pt.branch);
      const active = pt.id === mapState.activePointId;
      const scale = active ? 1.18 : 0.92;
      const shortTitle = pt.title.length > 22 ? pt.title.slice(0, 20) + '…' : pt.title;
      return '<g class="svg-point' + (active ? ' is-active' : '') + '" data-svg-point="' + escapeHtml(pt.id) + '" tabindex="0" role="button" aria-label="' + escapeHtml(pt.title) + '">' +
        (active ? '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="10" fill="' + escapeHtml(color) + '" fill-opacity="0.18" />' : '') +
        '<g class="svg-flag" transform="translate(' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ') scale(' + scale + ') translate(-4,-24)">' +
          '<path d="M4 24V3" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" />' +
          '<path d="M4.8 3.6L20.5 4.8L16.8 9.2L20.5 13.6L4.8 14.5Z" fill="' + escapeHtml(color) + '" stroke="#FFFFFF" stroke-width="1.5" stroke-linejoin="round" />' +
          '<path d="M4 24V3" fill="none" stroke="#3A3127" stroke-width="1.8" stroke-linecap="round" />' +
          '<circle cx="4" cy="2.6" r="1.7" fill="#FAF7F2" stroke="#3A3127" stroke-width="1.1" />' +
          '<circle cx="4" cy="24" r="1.8" fill="' + escapeHtml(color) + '" stroke="#FFFFFF" stroke-width="1" />' +
        '</g>' +
        '<text x="' + (p[0] + 6).toFixed(1) + '" y="' + (p[1] + 15).toFixed(1) + '" text-anchor="middle"' +
        ' font-family="Inter, sans-serif" font-size="' + (active ? 11 : 9.5) + '"' +
        ' font-weight="' + (active ? 700 : 500) + '" fill="#23201B">' + escapeHtml(shortTitle) + '</text>' +
        '</g>';
    }).join('');

    wrap.innerHTML =
      '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Схематическая карта мест проживания семьи">' +
        '<rect width="' + width + '" height="' + height + '" fill="#FCF9F4" />' +
        '<g stroke="#ECE5D8" stroke-width="1">' +
          '<line x1="0" y1="78" x2="' + width + '" y2="78" />' +
          '<line x1="0" y1="156" x2="' + width + '" y2="156" />' +
          '<line x1="0" y1="234" x2="' + width + '" y2="234" />' +
          '<line x1="170" y1="0" x2="170" y2="' + height + '" />' +
          '<line x1="340" y1="0" x2="340" y2="' + height + '" />' +
          '<line x1="510" y1="0" x2="510" y2="' + height + '" />' +
        '</g>' +
        flagsSvg +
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
    renderPointsList(points);

    if (mapState.isFallback || !mapState.leafletMap) {
      renderSvgFallback(points);
      return;
    }

    mapState.markersLayer.clearLayers();
    mapState.markerById.clear();

    points.forEach(function (pt) {
      if (!isValidCoords(pt.coords)) return;
      const color = getBranchColor(pt.branch);
      const isActive = pt.id === mapState.activePointId;
      const icon = window.L.divIcon({
        className: 'map-flag-wrapper',
        html: '<div class="map-flag-icon' + (isActive ? ' is-active' : '') + '" style="--branch-color:' + escapeHtml(color) + '">' + buildFlagSvg(color, isActive) + '</div>',
        iconSize: [30, 34],
        iconAnchor: [5.5, 31.5],
        popupAnchor: [10.5, -28]
      });

      const marker = window.L.marker(pt.coords, {
        icon: icon,
        title: pt.title,
        riseOnHover: true,
        riseOffset: 500,
        zIndexOffset: isActive ? 1000 : 0
      });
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

  function renderBranchesSection() {
    const panelsEl = document.getElementById('branch-panels');
    if (!panelsEl || !branches.length) return;

    panelsEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const active = state.activeBranch === b.id;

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
                        '<div class="etymology-myth-label">' + escapeHtml(et.structure.mythHeading || 'Что стоит отбросить сразу') + '</div>' +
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
        ' aria-labelledby="global-branch-tab-' + escapeHtml(b.id) + '"' +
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
  }

  /* ---------- 4. Поколенческое древо, модальное окно и лайтбокс ---------- */

  const peopleById = new Map();
  const branchGraphMap = new Map();
  const treeResizeObservers = new Map();
  let treeResizeBound = false;
  let lastFocusedEl = null;
  let lastLightboxOpener = null;

  const lightboxState = {
    items: [],
    index: 0,
    zoom: 1,
    fitMode: true,
    fittedW: 0,
    fittedH: 0,
    transcriptOpen: false
  };

  const lightboxPanState = {
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startScrollLeft: 0,
    startScrollTop: 0
  };

  function getStatusShortLabel(status) {
    const key = normalizeStatus(status);
    if (key === 'verified') return 'Архив';
    if (key === 'family') return 'Семья';
    return 'Гипотеза';
  }

  function normalizeTranscript(raw) {
    if (!raw) return null;
    if (typeof raw === 'string') {
      const text = raw.trim();
      return text ? { title: '', ref: '', text: text } : null;
    }
    if (typeof raw === 'object') {
      const title = raw.title ? String(raw.title).trim() : '';
      const ref = raw.ref ? String(raw.ref).trim() : '';
      const text = raw.text ? String(raw.text) : '';
      if (!title && !ref && !text.trim()) return null;
      return { title: title, ref: ref, text: text };
    }
    return null;
  }

  function getPersonMedia(person) {
    const items = [];
    const seen = new Set();
    const docTranscripts = data.documentTranscripts && typeof data.documentTranscripts === 'object'
      ? data.documentTranscripts
      : null;

    const pushItem = function (src, caption, kind, transcript) {
      const safe = safeLocalImg(src);
      if (!safe || seen.has(safe)) return;
      seen.add(safe);
      const dictTranscript = docTranscripts && Object.prototype.hasOwnProperty.call(docTranscripts, safe)
        ? docTranscripts[safe]
        : null;
      items.push({
        src: safe,
        caption: caption ? String(caption) : '',
        kind: kind === 'doc' ? 'doc' : 'photo',
        transcript: normalizeTranscript(transcript || dictTranscript || null)
      });
    };

    if (person && person.photo) {
      const defaultCaption = [person.name || '', person.years ? '(' + person.years + ')' : '']
        .filter(Boolean)
        .join(' ');
      pushItem(person.photo, defaultCaption, 'photo', null);
    }

    if (person && Array.isArray(person.gallery)) {
      person.gallery.forEach(function (entry) {
        if (!entry || typeof entry !== 'object') return;
        pushItem(entry.src, entry.caption || '', entry.kind, entry.transcript || null);
      });
    }

    return items;
  }

  function getPersonMediaCounts(person) {
    const media = getPersonMedia(person);
    let photos = 0;
    let docs = 0;
    media.forEach(function (m) {
      if (m.kind === 'doc') docs += 1;
      else photos += 1;
    });
    const validLinks = person && Array.isArray(person.links)
      ? person.links.filter(function (l) { return l && safeUrl(l.url); }).length
      : 0;
    docs += validLinks;
    return { photos: photos, docs: docs };
  }

  function buildBranchGraph(branchId, gens) {
    const nodeMap = new Map();
    const parentsMap = new Map();
    const childrenMap = new Map();
    const spousesMap = new Map();

    // Сначала регистрируем всех людей внутри ветки
    gens.forEach(function (gen, gIdx) {
      const people = Array.isArray(gen && gen.people) ? gen.people : [];
      people.forEach(function (person, orderIdx) {
        if (!person) return;
        const pid = person.id || ('gen' + gIdx + '_' + orderIdx);
        nodeMap.set(pid, {
          id: pid,
          key: branchId + '::' + pid,
          person: person,
          genIndex: gIdx,
          orderIndex: orderIdx,
          isIsolated: Boolean(person.isolated)
        });
        parentsMap.set(pid, new Set());
        childrenMap.set(pid, new Set());
        spousesMap.set(pid, new Map());
        peopleById.set(branchId + '::' + pid, { branchId: branchId, person: person, id: pid });
      });
    });

    function addSpouseEdge(aId, bId, label) {
      if (!nodeMap.has(aId) || !nodeMap.has(bId) || aId === bId) return;
      const cleanLabel = typeof label === 'string' ? label.trim() : '';
      const mapA = spousesMap.get(aId);
      const existingA = mapA.get(bId);
      if (!existingA) {
        mapA.set(bId, { id: bId, label: cleanLabel });
      } else if (!existingA.label && cleanLabel) {
        existingA.label = cleanLabel;
      }

      const mapB = spousesMap.get(bId);
      const existingB = mapB.get(aId);
      if (!existingB) {
        mapB.set(aId, { id: aId, label: cleanLabel });
      } else if (!existingB.label && cleanLabel) {
        existingB.label = cleanLabel;
      }
    }

    // Нормализуем родителей, детей и двусторонние супружеские связи
    nodeMap.forEach(function (meta, id) {
      const person = meta.person;
      if (Array.isArray(person.parents)) {
        person.parents.forEach(function (parentId) {
          if (typeof parentId !== 'string' || !nodeMap.has(parentId) || parentId === id) return;
          parentsMap.get(id).add(parentId);
          childrenMap.get(parentId).add(id);
        });
      }
      if (Array.isArray(person.spouses)) {
        person.spouses.forEach(function (sp) {
          if (!sp) return;
          if (typeof sp === 'string') {
            addSpouseEdge(id, sp, '');
          } else if (typeof sp === 'object' && typeof sp.id === 'string') {
            addSpouseEdge(id, sp.id, sp.label || '');
          }
        });
      }
    });

    return {
      branchId: branchId,
      nodeMap: nodeMap,
      parentsMap: parentsMap,
      childrenMap: childrenMap,
      spousesMap: spousesMap
    };
  }

  function makeStatusDotBadge(status) {
    const key = normalizeStatus(status);
    const badge = document.createElement('span');
    badge.className = 'tree-status-pill status-' + key;
    badge.title = statusLabels[key] || DEFAULT_STATUS_LABELS[key];
    badge.textContent = getStatusShortLabel(key);
    return badge;
  }

  function makeMediaBadgesEl(person) {
    const counts = getPersonMediaCounts(person);
    if (!counts.photos && !counts.docs) return null;
    const wrap = document.createElement('div');
    wrap.className = 'tree-node-badges';

    if (counts.photos > 0) {
      const ph = document.createElement('span');
      ph.className = 'tree-media-chip';
      ph.title = counts.photos + ' ' + pluralize(counts.photos, 'фотография', 'фотографии', 'фотографий');
      ph.textContent = '📷 ' + counts.photos;
      wrap.appendChild(ph);
    }

    if (counts.docs > 0) {
      const dc = document.createElement('span');
      dc.className = 'tree-media-chip';
      dc.title = counts.docs + ' ' + pluralize(counts.docs, 'документ/ссылка', 'документа/ссылки', 'документов/ссылок');
      dc.textContent = '📄 ' + counts.docs;
      wrap.appendChild(dc);
    }

    return wrap;
  }

  function makeTreeNodeCard(branchId, nodeMeta, branchColor, onImgLoad) {
    const person = nodeMeta.person;
    const statusKey = normalizeStatus(person.status);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tree-node-card status-' + statusKey + (nodeMeta.isIsolated ? ' is-isolated' : '');
    btn.setAttribute('data-person-key', nodeMeta.key);
    btn.setAttribute('data-person-id', nodeMeta.id);
    btn.setAttribute('data-branch-id', branchId);
    btn.setAttribute('data-status', statusKey);
    btn.style.setProperty('--branch-color', branchColor);

    const top = document.createElement('div');
    top.className = 'tree-node-top';
    top.appendChild(makeAvatarEl(person, branchColor, 'is-sm', onImgLoad));

    const info = document.createElement('div');
    info.className = 'tree-node-info';

    const nameEl = document.createElement('div');
    nameEl.className = 'tree-node-name';
    nameEl.textContent = person.name || 'Без имени';
    info.appendChild(nameEl);

    if (person.years) {
      const yearsEl = document.createElement('div');
      yearsEl.className = 'tree-node-years';
      yearsEl.textContent = person.years;
      info.appendChild(yearsEl);
    }

    if (person.place) {
      const placeEl = document.createElement('div');
      placeEl.className = 'tree-node-place';
      placeEl.textContent = person.place;
      info.appendChild(placeEl);
    }

    top.appendChild(info);
    btn.appendChild(top);

    const footer = document.createElement('div');
    footer.className = 'tree-node-meta';
    footer.appendChild(makeStatusDotBadge(statusKey));
    const badges = makeMediaBadgesEl(person);
    if (badges) footer.appendChild(badges);
    btn.appendChild(footer);

    return btn;
  }

  function makeListPersonCard(branchId, nodeMeta, branchColor) {
    const person = nodeMeta.person;
    const statusKey = normalizeStatus(person.status);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'person-card' + (nodeMeta.isIsolated ? ' is-isolated' : '');
    btn.setAttribute('data-person-key', nodeMeta.key);
    btn.setAttribute('data-person-id', nodeMeta.id);
    btn.style.setProperty('--branch-color', branchColor);

    const head = document.createElement('div');
    head.className = 'person-card-head';
    head.appendChild(makeAvatarEl(person, branchColor, 'is-md'));

    const main = document.createElement('div');
    main.className = 'person-card-main';

    const nameEl = document.createElement('div');
    nameEl.className = 'person-name';
    nameEl.textContent = person.name || 'Без имени';
    main.appendChild(nameEl);

    if (person.years) {
      const yearsEl = document.createElement('div');
      yearsEl.className = 'person-years';
      yearsEl.textContent = person.years;
      main.appendChild(yearsEl);
    }

    head.appendChild(main);
    btn.appendChild(head);

    if (person.place) {
      const placeEl = document.createElement('div');
      placeEl.className = 'person-place';
      placeEl.textContent = person.place;
      btn.appendChild(placeEl);
    }

    const footer = document.createElement('div');
    footer.className = 'person-card-footer';

    const leftMeta = document.createElement('div');
    leftMeta.className = 'person-card-footer-left';
    const fullBadge = document.createElement('span');
    fullBadge.className = 'status-badge status-' + statusKey;
    fullBadge.textContent = statusLabels[statusKey] || DEFAULT_STATUS_LABELS[statusKey];
    leftMeta.appendChild(fullBadge);
    const mediaBadges = makeMediaBadgesEl(person);
    if (mediaBadges) leftMeta.appendChild(mediaBadges);
    footer.appendChild(leftMeta);

    const more = document.createElement('span');
    more.className = 'person-more';
    more.textContent = 'Подробнее →';
    footer.appendChild(more);

    btn.appendChild(footer);
    return btn;
  }

  function makeRoundedOrthPath(x1, y1, busY, x2, y2) {
    if (Math.abs(x2 - x1) < 2) {
      return 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
        ' L ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
    }
    const dir = x2 > x1 ? 1 : -1;
    const rMax1 = Math.max(0, (busY - y1) * 0.5);
    const rMax2 = Math.max(0, (y2 - busY) * 0.5);
    const rMaxH = Math.abs(x2 - x1) * 0.5;
    const r1 = Math.min(8, rMax1, rMaxH);
    const r2 = Math.min(8, rMax2, rMaxH);

    return [
      'M', x1.toFixed(1), y1.toFixed(1),
      'L', x1.toFixed(1), (busY - r1).toFixed(1),
      'Q', x1.toFixed(1), busY.toFixed(1), (x1 + dir * r1).toFixed(1), busY.toFixed(1),
      'L', (x2 - dir * r2).toFixed(1), busY.toFixed(1),
      'Q', x2.toFixed(1), busY.toFixed(1), x2.toFixed(1), (busY + r2).toFixed(1),
      'L', x2.toFixed(1), y2.toFixed(1)
    ].join(' ');
  }

  function getPanelScale(panel) {
    const val = parseFloat(panel && panel.dataset.scale ? panel.dataset.scale : '1');
    if (!Number.isFinite(val) || val <= 0) return 1;
    return Math.max(0.42, Math.min(1.5, val));
  }

  function syncScalerSize(panel) {
    if (!panel) return;
    const scaler = panel.querySelector('.tree-graph-scaler');
    const canvas = panel.querySelector('.tree-graph-canvas');
    if (!scaler || !canvas) return;
    const scale = getPanelScale(panel);
    const w = canvas.offsetWidth;
    const h = canvas.offsetHeight;
    canvas.style.transform = scale === 1 ? 'none' : 'scale(' + scale.toFixed(4) + ')';
    scaler.style.width = w ? Math.ceil(w * scale) + 'px' : '';
    scaler.style.height = h ? Math.ceil(h * scale) + 'px' : '';
    const zoomReadout = panel.querySelector('.tree-zoom-value');
    if (zoomReadout) {
      zoomReadout.textContent = Math.round(scale * 100) + '%';
    }
  }

  function setPanelScale(panel, nextScale) {
    if (!panel) return;
    const clamped = Math.max(0.42, Math.min(1.5, Math.round(nextScale * 100) / 100));
    panel.dataset.scale = String(clamped);
    syncScalerSize(panel);
    drawTreeLines(panel);
  }

  function fitPanelToWidth(panel) {
    if (!panel || panel.hidden || panel.dataset.viewMode === 'list') return;
    const viewport = panel.querySelector('.tree-graph-viewport');
    const canvas = panel.querySelector('.tree-graph-canvas');
    if (!viewport || !canvas) return;
    const avail = Math.max(240, viewport.clientWidth - 28);
    const naturalW = canvas.offsetWidth;
    if (!naturalW) return;
    const next = Math.max(0.42, Math.min(1.0, avail / naturalW));
    setPanelScale(panel, next);
  }

  function drawTreeLines(panel) {
    if (!panel || panel.hidden || panel.dataset.viewMode === 'list') return;
    const branchId = panel.getAttribute('data-branch-id');
    const graph = branchGraphMap.get(branchId);
    const canvas = panel.querySelector('.tree-graph-canvas');
    const svg = panel.querySelector('.tree-svg-layer');
    if (!graph || !canvas || !svg) return;

    const branchColor = getBranchColor(branchId);
    const scale = getPanelScale(panel);

    // Очищаем старые пути перед замером, чтобы проверить нужную высоту зазоров
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    // Индексируем DOM-узлы карточек и супружеских связей
    const cardEls = new Map();
    canvas.querySelectorAll('.tree-node-card[data-person-id]').forEach(function (el) {
      cardEls.set(el.getAttribute('data-person-id'), el);
    });

    const coupleBondEls = new Map();
    canvas.querySelectorAll('.couple-bond[data-couple-key]').forEach(function (el) {
      coupleBondEls.set(el.getAttribute('data-couple-key'), el);
    });

    const gapEls = new Map();
    canvas.querySelectorAll('.tree-row-gap[data-gap-after]').forEach(function (el) {
      gapEls.set(Number(el.getAttribute('data-gap-after')), el);
    });

    // Группируем детей по зазорам и родительским группам
    const groupsByGap = new Map();

    graph.nodeMap.forEach(function (childMeta, childId) {
      if (childMeta.isIsolated || childMeta.genIndex <= 0) return;
      if (!cardEls.has(childId)) return;

      const allParents = Array.from(graph.parentsMap.get(childId) || []).filter(function (pid) {
        const pm = graph.nodeMap.get(pid);
        return pm && !pm.isIsolated && cardEls.has(pid) && pm.genIndex < childMeta.genIndex;
      });
      if (!allParents.length) return;

      // Приоритет — родители из непосредственно предыдущего поколения
      const prevGenParents = allParents.filter(function (pid) {
        return graph.nodeMap.get(pid).genIndex === childMeta.genIndex - 1;
      });
      const targetParents = prevGenParents.length ? prevGenParents : allParents;

      // Ищем видимую супружескую пару среди родителей
      let matchedCoupleKey = '';
      let matchedCoupleIds = null;
      if (targetParents.length >= 2) {
        for (let i = 0; i < targetParents.length && !matchedCoupleKey; i++) {
          for (let j = i + 1; j < targetParents.length; j++) {
            const pairKey = [targetParents[i], targetParents[j]].sort().join('|');
            if (coupleBondEls.has(pairKey)) {
              matchedCoupleKey = pairKey;
              matchedCoupleIds = [targetParents[i], targetParents[j]].sort();
              break;
            }
          }
        }
      }

      if (matchedCoupleKey) {
        const pMeta0 = graph.nodeMap.get(matchedCoupleIds[0]);
        const gapAfter = pMeta0 ? pMeta0.genIndex : childMeta.genIndex - 1;
        if (!groupsByGap.has(gapAfter)) groupsByGap.set(gapAfter, new Map());
        const gapGroups = groupsByGap.get(gapAfter);
        if (!gapGroups.has('couple:' + matchedCoupleKey)) {
          gapGroups.set('couple:' + matchedCoupleKey, {
            type: 'couple',
            coupleKey: matchedCoupleKey,
            parentIds: matchedCoupleIds,
            childIds: []
          });
        }
        gapGroups.get('couple:' + matchedCoupleKey).childIds.push(childId);
      } else {
        targetParents.forEach(function (pid) {
          const pMeta = graph.nodeMap.get(pid);
          const gapAfter = pMeta ? pMeta.genIndex : childMeta.genIndex - 1;
          if (!groupsByGap.has(gapAfter)) groupsByGap.set(gapAfter, new Map());
          const gapGroups = groupsByGap.get(gapAfter);
          const key = 'single:' + pid;
          if (!gapGroups.has(key)) {
            gapGroups.set(key, {
              type: 'single',
              parentIds: [pid],
              childIds: []
            });
          }
          gapGroups.get(key).childIds.push(childId);
        });
      }
    });

    // Подстраиваем высоту зазоров, чтобы несколько шин не слипались
    gapEls.forEach(function (gapEl, gapIdx) {
      const gapGroups = groupsByGap.get(gapIdx);
      const count = gapGroups ? gapGroups.size : 0;
      const desired = count > 2 ? Math.max(54, 24 + count * 10) : 54;
      gapEl.style.minHeight = desired + 'px';
    });

    // Актуализируем размеры контейнера и SVG после подстройки зазоров
    syncScalerSize(panel);
    const canvasRect = canvas.getBoundingClientRect();
    const width = canvas.offsetWidth;
    const height = canvas.offsetHeight;
    if (!width || !height) return;

    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);

    const toRel = function (rect) {
      return {
        left: (rect.left - canvasRect.left) / scale,
        right: (rect.right - canvasRect.left) / scale,
        top: (rect.top - canvasRect.top) / scale,
        bottom: (rect.bottom - canvasRect.top) / scale,
        centerX: (rect.left + rect.width / 2 - canvasRect.left) / scale,
        centerY: (rect.top + rect.height / 2 - canvasRect.top) / scale
      };
    };

    const svgNS = 'http://www.w3.org/2000/svg';

    groupsByGap.forEach(function (gapGroups, gapIdx) {
      const groups = Array.from(gapGroups.values());
      if (!groups.length) return;

      // Вычисляем точки выхода для сортировки групп слева направо
      groups.forEach(function (g) {
        if (g.type === 'couple') {
          const bondEl = coupleBondEls.get(g.coupleKey);
          const br = bondEl ? toRel(bondEl.getBoundingClientRect()) : null;
          if (br) {
            g.startX = br.centerX;
            g.startY = br.centerY + 2;
          } else {
            const p0 = toRel(cardEls.get(g.parentIds[0]).getBoundingClientRect());
            g.startX = p0.centerX;
            g.startY = p0.bottom;
          }
        } else {
          const p0 = toRel(cardEls.get(g.parentIds[0]).getBoundingClientRect());
          g.startX = p0.centerX;
          g.startY = p0.bottom;
        }
      });

      groups.sort(function (a, b) { return a.startX - b.startX; });

      const gapEl = gapEls.get(gapIdx);
      let gapTop;
      let gapBottom;
      if (gapEl) {
        const gr = toRel(gapEl.getBoundingClientRect());
        gapTop = gr.top;
        gapBottom = gr.bottom;
      } else {
        const firstChild = toRel(cardEls.get(groups[0].childIds[0]).getBoundingClientRect());
        gapTop = groups[0].startY + 8;
        gapBottom = firstChild.top - 8;
      }

      const gapHeight = Math.max(24, gapBottom - gapTop);
      const step = groups.length > 1 ? Math.min(9, Math.max(4, (gapHeight - 18) / (groups.length - 1))) : 0;
      const totalSpan = step * (groups.length - 1);
      const baseBusY = gapTop + (gapHeight - totalSpan) / 2;

      groups.forEach(function (g, idx) {
        const busY = baseBusY + idx * step;
        const anyParentHyp = g.parentIds.some(function (pid) {
          const pm = graph.nodeMap.get(pid);
          return pm && normalizeStatus(pm.person.status) === 'hypothesis';
        });

        g.childIds.forEach(function (childId) {
          const childEl = cardEls.get(childId);
          if (!childEl) return;
          const cr = toRel(childEl.getBoundingClientRect());
          const childMeta = graph.nodeMap.get(childId);
          const isHyp = anyParentHyp || (childMeta && normalizeStatus(childMeta.person.status) === 'hypothesis');

          const path = document.createElementNS(svgNS, 'path');
          path.setAttribute('d', makeRoundedOrthPath(g.startX, g.startY, busY, cr.centerX, cr.top));
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', branchColor);
          path.setAttribute('stroke-width', '2');
          path.setAttribute('stroke-linecap', 'round');
          path.setAttribute('stroke-linejoin', 'round');
          if (isHyp) {
            path.setAttribute('stroke-dasharray', '5 4');
            path.classList.add('tree-edge', 'is-hypothesis');
          } else {
            path.classList.add('tree-edge');
          }
          const nodeIds = g.parentIds.concat([childId]);
          path.setAttribute('data-nodes', nodeIds.join(' '));
          svg.appendChild(path);
        });
      });
    });
  }

  function scheduleDrawTreeLines(panel) {
    if (!panel || panel.hidden || panel.dataset.viewMode === 'list') return;
    if (panel._drawRaf) cancelAnimationFrame(panel._drawRaf);
    panel._drawRaf = requestAnimationFrame(function () {
      panel._drawRaf = 0;
      drawTreeLines(panel);
    });
  }

  function bindGraphInteractions(panel) {
    const viewport = panel.querySelector('.tree-graph-viewport');
    const canvas = panel.querySelector('.tree-graph-canvas');
    if (!viewport || !canvas) return;

    // Hover / focus подсветка связей
    function applyHighlight(nodeId) {
      const edges = canvas.querySelectorAll('.tree-edge');
      if (!edges.length) return;
      if (!nodeId) {
        edges.forEach(function (edge) {
          edge.classList.remove('is-highlighted', 'is-dimmed');
        });
        return;
      }
      edges.forEach(function (edge) {
        const list = (edge.getAttribute('data-nodes') || '').split(/\s+/);
        if (list.indexOf(nodeId) !== -1) {
          edge.classList.add('is-highlighted');
          edge.classList.remove('is-dimmed');
        } else {
          edge.classList.remove('is-highlighted');
          edge.classList.add('is-dimmed');
        }
      });
    }

    canvas.addEventListener('mouseover', function (e) {
      const card = e.target.closest('.tree-node-card[data-person-id]');
      if (!card || !canvas.contains(card)) return;
      applyHighlight(card.getAttribute('data-person-id'));
    });

    canvas.addEventListener('mouseout', function (e) {
      const card = e.target.closest('.tree-node-card[data-person-id]');
      if (!card) return;
      const related = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.tree-node-card[data-person-id]') : null;
      if (related !== card) {
        applyHighlight(related ? related.getAttribute('data-person-id') : '');
      }
    });

    canvas.addEventListener('focusin', function (e) {
      const card = e.target.closest('.tree-node-card[data-person-id]');
      if (card) applyHighlight(card.getAttribute('data-person-id'));
    });

    canvas.addEventListener('focusout', function () {
      applyHighlight('');
    });

    // Drag-to-scroll мышью (порог > 5px, чтобы клик по карточкам работал без помех)
    let isPointerDown = false;
    let didDrag = false;
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;
    let startScrollTop = 0;

    viewport.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (e.target.closest('.tree-toolbar')) return;
      isPointerDown = true;
      didDrag = false;
      startX = e.clientX;
      startY = e.clientY;
      startScrollLeft = viewport.scrollLeft;
      startScrollTop = viewport.scrollTop;
    });

    window.addEventListener('pointermove', function (e) {
      if (!isPointerDown) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!didDrag && Math.hypot(dx, dy) > 5) {
        didDrag = true;
        viewport.classList.add('is-dragging');
      }
      if (didDrag) {
        viewport.scrollLeft = startScrollLeft - dx;
        viewport.scrollTop = startScrollTop - dy;
        e.preventDefault();
      }
    });

    window.addEventListener('pointerup', function () {
      if (!isPointerDown) return;
      isPointerDown = false;
      viewport.classList.remove('is-dragging');
      if (didDrag) {
        // Подавляем один синтетический click после перетаскивания
        const suppressClick = function (evt) {
          evt.stopPropagation();
          evt.preventDefault();
        };
        viewport.addEventListener('click', suppressClick, { capture: true, once: true });
        setTimeout(function () {
          viewport.removeEventListener('click', suppressClick, { capture: true });
        }, 0);
        didDrag = false;
      }
    });

    // ResizeObserver для автоперерисовки линий
    if (typeof ResizeObserver !== 'undefined') {
      const old = treeResizeObservers.get(panel.id);
      if (old) old.disconnect();
      const ro = new ResizeObserver(function () {
        if (!panel.hidden && panel.dataset.viewMode !== 'list') {
          scheduleDrawTreeLines(panel);
        }
      });
      ro.observe(viewport);
      ro.observe(canvas);
      treeResizeObservers.set(panel.id, ro);
    }
  }

  function buildGenerationUnits(genPeople, graph, prevOrderMap) {
    const regular = genPeople.filter(function (meta) { return !meta.isIsolated; });
    const isolated = genPeople.filter(function (meta) { return meta.isIsolated; });
    const regularIds = new Set(regular.map(function (meta) { return meta.id; }));
    const used = new Set();
    const units = [];

    regular.forEach(function (meta) {
      if (used.has(meta.id)) return;
      const spouseEntries = graph.spousesMap.get(meta.id);
      let partnerMeta = null;
      let bondLabel = '';

      if (spouseEntries) {
        spouseEntries.forEach(function (edge) {
          if (partnerMeta) return;
          if (!used.has(edge.id) && regularIds.has(edge.id)) {
            const candidate = graph.nodeMap.get(edge.id);
            if (candidate && candidate.genIndex === meta.genIndex) {
              partnerMeta = candidate;
              bondLabel = edge.label || '';
            }
          }
        });
      }

      if (partnerMeta) {
        used.add(meta.id);
        used.add(partnerMeta.id);
        const pairKey = [meta.id, partnerMeta.id].sort().join('|');
        units.push({
          type: 'couple',
          members: [meta, partnerMeta],
          coupleKey: pairKey,
          label: bondLabel,
          firstOrder: Math.min(meta.orderIndex, partnerMeta.orderIndex)
        });
      } else {
        used.add(meta.id);
        units.push({
          type: 'single',
          members: [meta],
          firstOrder: meta.orderIndex
        });
      }
    });

    // Сортировка юнитов поколения g > 0 по среднему X-индексу (barycenter) родителей в g - 1
    if (prevOrderMap && prevOrderMap.size) {
      units.forEach(function (unit) {
        const parentPositions = [];
        unit.members.forEach(function (member) {
          const parents = graph.parentsMap.get(member.id);
          if (!parents) return;
          parents.forEach(function (pid) {
            if (prevOrderMap.has(pid)) {
              parentPositions.push(prevOrderMap.get(pid));
            }
          });
        });
        if (parentPositions.length) {
          const sum = parentPositions.reduce(function (acc, val) { return acc + val; }, 0);
          unit.barycenter = sum / parentPositions.length;
        } else {
          unit.barycenter = Infinity;
        }
      });

      units.sort(function (a, b) {
        if (a.barycenter !== b.barycenter) return a.barycenter - b.barycenter;
        return a.firstOrder - b.firstOrder;
      });
    }

    return { units: units, isolated: isolated };
  }

  function renderTreeSection() {
    const panelsEl = document.getElementById('tree-panels');
    if (!panelsEl || !branches.length) return;

    peopleById.clear();
    branchGraphMap.clear();
    treeResizeObservers.forEach(function (ro) { ro.disconnect(); });
    treeResizeObservers.clear();
    panelsEl.innerHTML = '';

    branches.forEach(function (b) {
      const color = getBranchColor(b.id);
      const active = state.activeBranch === b.id;
      const bTree = treeData[b.id] || {};
      const gens = Array.isArray(bTree.generations) ? bTree.generations : [];
      const graph = buildBranchGraph(b.id, gens);
      branchGraphMap.set(b.id, graph);

      const panel = document.createElement('div');
      panel.className = 'tree-panel';
      panel.id = 'tree-panel-' + b.id;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', 'global-branch-tab-' + b.id);
      panel.setAttribute('data-branch-id', b.id);
      panel.dataset.viewMode = 'list';
      panel.dataset.scale = '1';
      panel.style.setProperty('--branch-color', color);
      if (!active) panel.hidden = true;

      const heading = document.createElement('h3');
      heading.className = 'tree-branch-heading';
      heading.textContent = b.name || b.shortName || b.id;
      panel.appendChild(heading);

      if (bTree.note) {
        const note = document.createElement('div');
        note.className = 'tree-note';
        note.textContent = bTree.note;
        panel.appendChild(note);
      }

      // Компактный тулбар над деревом
      const toolbar = document.createElement('div');
      toolbar.className = 'tree-toolbar';

      const viewSwitch = document.createElement('div');
      viewSwitch.className = 'tree-view-switch';
      viewSwitch.setAttribute('role', 'group');
      viewSwitch.setAttribute('aria-label', 'Режим отображения древа');

      const graphModeBtn = document.createElement('button');
      graphModeBtn.type = 'button';
      graphModeBtn.className = 'tree-switch-btn';
      graphModeBtn.setAttribute('data-view', 'graph');
      graphModeBtn.setAttribute('aria-pressed', 'false');
      graphModeBtn.textContent = 'Графическое дерево';

      const listModeBtn = document.createElement('button');
      listModeBtn.type = 'button';
      listModeBtn.className = 'tree-switch-btn is-active';
      listModeBtn.setAttribute('data-view', 'list');
      listModeBtn.setAttribute('aria-pressed', 'true');
      listModeBtn.textContent = 'По поколениям';

      viewSwitch.appendChild(graphModeBtn);
      viewSwitch.appendChild(listModeBtn);
      toolbar.appendChild(viewSwitch);

      const zoomControls = document.createElement('div');
      zoomControls.className = 'tree-zoom-controls';
      zoomControls.setAttribute('role', 'group');
      zoomControls.setAttribute('aria-label', 'Масштаб дерева');
      zoomControls.hidden = true;

      const zoomOutBtn = document.createElement('button');
      zoomOutBtn.type = 'button';
      zoomOutBtn.className = 'tree-zoom-btn';
      zoomOutBtn.setAttribute('aria-label', 'Уменьшить масштаб');
      zoomOutBtn.textContent = '−';

      const zoomVal = document.createElement('span');
      zoomVal.className = 'tree-zoom-value';
      zoomVal.textContent = '100%';

      const zoomInBtn = document.createElement('button');
      zoomInBtn.type = 'button';
      zoomInBtn.className = 'tree-zoom-btn';
      zoomInBtn.setAttribute('aria-label', 'Увеличить масштаб');
      zoomInBtn.textContent = '+';

      const fitBtn = document.createElement('button');
      fitBtn.type = 'button';
      fitBtn.className = 'tree-zoom-btn tree-fit-btn';
      fitBtn.textContent = 'По ширине';

      zoomControls.appendChild(zoomOutBtn);
      zoomControls.appendChild(zoomVal);
      zoomControls.appendChild(zoomInBtn);
      zoomControls.appendChild(fitBtn);
      toolbar.appendChild(zoomControls);

      const legend = document.createElement('div');
      legend.className = 'tree-legend';
      legend.setAttribute('aria-label', 'Обозначение связей');
      legend.hidden = true;
      [
        { sym: '══', text: 'брак' },
        { sym: '──', text: 'родство' },
        { sym: '┈', text: 'гипотеза' }
      ].forEach(function (item) {
        const span = document.createElement('span');
        span.className = 'tree-legend-item';
        const sym = document.createElement('span');
        sym.className = 'tree-legend-sym';
        sym.setAttribute('aria-hidden', 'true');
        sym.textContent = item.sym;
        span.appendChild(sym);
        span.appendChild(document.createTextNode(' ' + item.text));
        legend.appendChild(span);
      });
      toolbar.appendChild(legend);
      panel.appendChild(toolbar);

      // Режим 1: Графическое дерево
      const viewport = document.createElement('div');
      viewport.className = 'tree-graph-viewport';
      viewport.hidden = true;

      const scaler = document.createElement('div');
      scaler.className = 'tree-graph-scaler';

      const canvas = document.createElement('div');
      canvas.className = 'tree-graph-canvas';

      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'tree-svg-layer');
      svg.setAttribute('aria-hidden', 'true');
      canvas.appendChild(svg);

      const rowsWrap = document.createElement('div');
      rowsWrap.className = 'tree-rows';

      const onImgLoad = function () {
        scheduleDrawTreeLines(panel);
      };

      let prevOrderMap = new Map();

      gens.forEach(function (gen, gIdx) {
        const people = Array.isArray(gen && gen.people) ? gen.people : [];
        const genMetas = [];
        people.forEach(function (person, orderIdx) {
          if (!person) return;
          const pid = person.id || ('gen' + gIdx + '_' + orderIdx);
          const meta = graph.nodeMap.get(pid);
          if (meta) genMetas.push(meta);
        });

        const layout = buildGenerationUnits(genMetas, graph, gIdx > 0 ? prevOrderMap : null);

        if (gIdx > 0) {
          const gap = document.createElement('div');
          gap.className = 'tree-row-gap';
          gap.setAttribute('data-gap-after', String(gIdx - 1));
          gap.setAttribute('aria-hidden', 'true');
          rowsWrap.appendChild(gap);
        }

        const row = document.createElement('div');
        row.className = 'tree-row';
        row.setAttribute('data-gen-index', String(gIdx));

        const rowLabel = document.createElement('div');
        rowLabel.className = 'tree-row-label';
        rowLabel.textContent = (gen && gen.label) ? gen.label : ('Поколение ' + (gIdx + 1));
        row.appendChild(rowLabel);

        const rowContent = document.createElement('div');
        rowContent.className = 'tree-row-content';

        const unitsWrap = document.createElement('div');
        unitsWrap.className = 'tree-row-units';

        const nextOrderMap = new Map();
        let slotIdx = 0;

        layout.units.forEach(function (unit) {
          if (unit.type === 'couple') {
            const couple = document.createElement('div');
            couple.className = 'tree-couple';

            const m0 = unit.members[0];
            const m1 = unit.members[1];
            couple.appendChild(makeTreeNodeCard(b.id, m0, color, onImgLoad));
            nextOrderMap.set(m0.id, slotIdx);
            slotIdx += 1;

            const bond = document.createElement('div');
            bond.className = 'couple-bond';
            bond.setAttribute('data-couple-key', unit.coupleKey);
            bond.setAttribute('aria-hidden', 'true');
            const bondLine = document.createElement('span');
            bondLine.className = 'couple-bond-line';
            bond.appendChild(bondLine);
            if (unit.label) {
              const chip = document.createElement('span');
              chip.className = 'couple-label';
              chip.textContent = unit.label;
              bond.appendChild(chip);
            }
            couple.appendChild(bond);

            couple.appendChild(makeTreeNodeCard(b.id, m1, color, onImgLoad));
            nextOrderMap.set(m1.id, slotIdx);
            slotIdx += 1;

            unitsWrap.appendChild(couple);
          } else {
            const unitEl = document.createElement('div');
            unitEl.className = 'tree-unit';
            const m = unit.members[0];
            unitEl.appendChild(makeTreeNodeCard(b.id, m, color, onImgLoad));
            nextOrderMap.set(m.id, slotIdx);
            slotIdx += 1;
            unitsWrap.appendChild(unitEl);
          }
        });

        rowContent.appendChild(unitsWrap);

        if (layout.isolated.length) {
          const isoGroup = document.createElement('div');
          isoGroup.className = 'tree-isolated-group';

          const isoLabel = document.createElement('div');
          isoLabel.className = 'tree-isolated-label';
          isoLabel.textContent = 'Отдельно / гипотеза';
          isoGroup.appendChild(isoLabel);

          const isoCards = document.createElement('div');
          isoCards.className = 'tree-isolated-cards';
          layout.isolated.forEach(function (isoMeta) {
            isoCards.appendChild(makeTreeNodeCard(b.id, isoMeta, color, onImgLoad));
          });
          isoGroup.appendChild(isoCards);
          rowContent.appendChild(isoGroup);
        }

        row.appendChild(rowContent);
        rowsWrap.appendChild(row);
        prevOrderMap = nextOrderMap;
      });

      canvas.appendChild(rowsWrap);
      scaler.appendChild(canvas);
      viewport.appendChild(scaler);
      panel.appendChild(viewport);

      // Режим 2: По поколениям (по умолчанию, используется также при печати)
      const listStack = document.createElement('div');
      listStack.className = 'generations-stack';
      listStack.hidden = false;

      gens.forEach(function (gen, gIdx) {
        if (gIdx > 0) {
          const conn = document.createElement('div');
          conn.className = 'generation-connector';
          conn.setAttribute('aria-hidden', 'true');
          conn.textContent = '↓';
          listStack.appendChild(conn);
        }

        const row = document.createElement('div');
        row.className = 'generation-row';

        const label = document.createElement('div');
        label.className = 'generation-label';
        label.textContent = (gen && gen.label) ? gen.label : ('Поколение ' + (gIdx + 1));
        row.appendChild(label);

        const peopleWrap = document.createElement('div');
        peopleWrap.className = 'generation-people';

        const people = Array.isArray(gen && gen.people) ? gen.people : [];
        people.forEach(function (person, orderIdx) {
          if (!person) return;
          const pid = person.id || ('gen' + gIdx + '_' + orderIdx);
          const meta = graph.nodeMap.get(pid);
          if (meta) {
            peopleWrap.appendChild(makeListPersonCard(b.id, meta, color));
          }
        });

        row.appendChild(peopleWrap);
        listStack.appendChild(row);
      });

      panel.appendChild(listStack);

      // Переключение режима Графическое дерево / По поколениям
      function setViewMode(mode) {
        const isGraph = mode === 'graph';
        panel.dataset.viewMode = isGraph ? 'graph' : 'list';
        graphModeBtn.classList.toggle('is-active', isGraph);
        graphModeBtn.setAttribute('aria-pressed', isGraph ? 'true' : 'false');
        listModeBtn.classList.toggle('is-active', !isGraph);
        listModeBtn.setAttribute('aria-pressed', !isGraph ? 'true' : 'false');
        zoomControls.hidden = !isGraph;
        legend.hidden = !isGraph;
        viewport.hidden = !isGraph;
        listStack.hidden = isGraph;
        if (isGraph) {
          scheduleDrawTreeLines(panel);
        }
      }

      graphModeBtn.addEventListener('click', function () { setViewMode('graph'); });
      listModeBtn.addEventListener('click', function () { setViewMode('list'); });

      zoomOutBtn.addEventListener('click', function () {
        setPanelScale(panel, getPanelScale(panel) - 0.15);
      });
      zoomInBtn.addEventListener('click', function () {
        setPanelScale(panel, getPanelScale(panel) + 0.15);
      });
      fitBtn.addEventListener('click', function () {
        fitPanelToWidth(panel);
      });

      panelsEl.appendChild(panel);
      bindGraphInteractions(panel);
    });

    // Открытие модалки по клику на любую карточку (в обоих режимах)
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

    // Первичная отрисовка линий для активной вкладки
    const activePanel = document.getElementById('tree-panel-' + state.activeBranch);
    if (activePanel) {
      scheduleDrawTreeLines(activePanel);
    }

    if (!treeResizeBound) {
      treeResizeBound = true;
      window.addEventListener('resize', function () {
        const cur = document.getElementById('tree-panel-' + state.activeBranch);
        if (cur && !cur.hidden && cur.dataset.viewMode !== 'list') {
          scheduleDrawTreeLines(cur);
        }
      });
    }
  }

  function navigateToRelative(targetBranchId, targetPersonId) {
    if (!targetBranchId || !targetPersonId) return;
    const entry = peopleById.get(targetBranchId + '::' + targetPersonId);
    if (!entry) return;

    if (state.activeBranch !== targetBranchId) {
      selectGlobalBranch(targetBranchId);
    }

    // Плавно прокручиваем к нужной карточке под модалкой
    requestAnimationFrame(function () {
      const panel = document.getElementById('tree-panel-' + targetBranchId);
      if (panel) {
        const cards = panel.querySelectorAll('[data-person-id]');
        let card = null;
        for (let i = 0; i < cards.length; i++) {
          if (cards[i].getAttribute('data-person-id') === targetPersonId && !cards[i].closest('[hidden]')) {
            card = cards[i];
            break;
          }
        }
        if (card) {
          lastFocusedEl = card;
          if (typeof card.scrollIntoView === 'function') {
            card.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
          }
        }
      }
    });

    openPersonModal(entry.branchId, entry.person);
  }

  function renderPlacesSection(person) {
    const wrap = document.getElementById('modal-places-wrap');
    const container = document.getElementById('modal-places');
    if (!wrap || !container) return;

    container.innerHTML = '';

    const rawKeys = [];
    if (person && Array.isArray(person.placeKeys)) {
      person.placeKeys.forEach(function (k) {
        if (typeof k === 'string' && k.trim()) rawKeys.push(k.trim());
      });
    } else if (person && typeof person.placeKey === 'string' && person.placeKey.trim()) {
      rawKeys.push(person.placeKey.trim());
    }

    const seen = new Set();
    const profiles = [];
    rawKeys.forEach(function (key) {
      if (seen.has(key)) return;
      seen.add(key);
      if (Object.prototype.hasOwnProperty.call(placeProfiles, key)) {
        const profile = placeProfiles[key];
        if (profile && typeof profile === 'object') {
          profiles.push({ key: key, profile: profile });
        }
      }
    });

    if (!profiles.length) {
      wrap.hidden = true;
      return;
    }

    profiles.forEach(function (entry, idx) {
      const profile = entry.profile;
      const details = document.createElement('details');
      details.className = 'place-card';
      details.setAttribute('data-place-key', entry.key);
      if (idx === 0) {
        details.open = true;
      }

      const mapPointId = typeof profile.mapPointId === 'string' && pointMap.has(profile.mapPointId)
        ? profile.mapPointId
        : '';

      const rows = [];
      if (profile.geography) {
        rows.push(
          '<div class="place-card-row">' +
            '<span class="place-card-label">Где находится</span>' +
            '<p class="place-card-text">' + escapeHtml(profile.geography) + '</p>' +
          '</div>'
        );
      }
      if (profile.clan) {
        rows.push(
          '<div class="place-card-row place-card-row-clan">' +
            '<span class="place-card-label">Однофамильцы и родовой кластер</span>' +
            '<p class="place-card-text">' + escapeHtml(profile.clan) + '</p>' +
          '</div>'
        );
      }
      if (profile.source) {
        rows.push(
          '<p class="place-card-source"><strong>Источник:</strong> ' + escapeHtml(profile.source) + '</p>'
        );
      }
      if (mapPointId) {
        rows.push(
          '<button type="button" class="place-card-map-btn" data-map-point-id="' + escapeHtml(mapPointId) + '">' +
            'Показать на карте <span aria-hidden="true">↗</span>' +
          '</button>'
        );
      }

      details.innerHTML =
        '<summary>' +
          '<span class="place-card-arrow" aria-hidden="true">▸</span>' +
          '<span class="place-card-summary-main">' +
            '<span class="place-card-title">' + escapeHtml(profile.title || profile.shortLabel || entry.key) + '</span>' +
            renderStatusBadge(profile.status) +
          '</span>' +
        '</summary>' +
        '<div class="place-card-body">' +
          rows.join('') +
        '</div>';

      const mapBtn = details.querySelector('.place-card-map-btn');
      if (mapBtn && mapPointId) {
        mapBtn.addEventListener('click', function () {
          const targetPoint = pointMap.get(mapPointId);
          closePersonModal();
          if (targetPoint && targetPoint.branch && targetPoint.branch !== state.activeBranch) {
            selectGlobalBranch(targetPoint.branch);
          }
          const mapSection = document.getElementById('map-section');
          if (mapSection && typeof mapSection.scrollIntoView === 'function') {
            mapSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          window.setTimeout(function () {
            if (mapState.leafletMap && !mapState.isFallback && typeof mapState.leafletMap.invalidateSize === 'function') {
              mapState.leafletMap.invalidateSize();
            }
            selectMapPoint(mapPointId, true);
          }, 320);
        });
      }

      container.appendChild(details);
    });

    wrap.hidden = false;
  }

  function renderRelativesSection(branchId, person) {
    const wrap = document.getElementById('modal-relatives-wrap');
    const container = document.getElementById('modal-relatives');
    if (!wrap || !container) return;

    container.innerHTML = '';
    const graph = branchGraphMap.get(branchId);
    const personId = person && person.id ? person.id : '';

    const groups = [];

    if (graph && personId && graph.nodeMap.has(personId)) {
      const parentIds = Array.from(graph.parentsMap.get(personId) || []);
      if (parentIds.length) {
        groups.push({
          title: 'Родители',
          items: parentIds.map(function (id) {
            const m = graph.nodeMap.get(id);
            return m ? { branchId: branchId, personId: id, name: m.person.name, note: m.person.years || '' } : null;
          }).filter(Boolean)
        });
      }

      const spouseMap = graph.spousesMap.get(personId);
      if (spouseMap && spouseMap.size) {
        const spItems = [];
        spouseMap.forEach(function (edge) {
          const m = graph.nodeMap.get(edge.id);
          if (m) {
            spItems.push({
              branchId: branchId,
              personId: edge.id,
              name: m.person.name,
              note: edge.label || m.person.years || ''
            });
          }
        });
        if (spItems.length) {
          groups.push({ title: 'Супруг(а)', items: spItems });
        }
      }

      const childIds = Array.from(graph.childrenMap.get(personId) || []);
      if (childIds.length) {
        groups.push({
          title: 'Дети',
          items: childIds.map(function (id) {
            const m = graph.nodeMap.get(id);
            return m ? { branchId: branchId, personId: id, name: m.person.name, note: m.person.years || '' } : null;
          }).filter(Boolean)
        });
      }
    }

    if (person && Array.isArray(person.crossLinks) && person.crossLinks.length) {
      const crossItems = [];
      person.crossLinks.forEach(function (cl) {
        if (!cl || typeof cl !== 'object') return;
        const entry = peopleById.get(cl.branchId + '::' + cl.personId);
        if (!entry) return;
        const branchLabel = getBranchShortName(cl.branchId);
        const relNote = [cl.relation || '', branchLabel].filter(Boolean).join(' · ');
        crossItems.push({
          branchId: cl.branchId,
          personId: cl.personId,
          name: entry.person.name,
          note: relNote,
          cross: true
        });
      });
      if (crossItems.length) {
        groups.push({ title: 'В другой ветке', items: crossItems });
      }
    }

    if (!groups.length) {
      wrap.hidden = true;
      return;
    }

    groups.forEach(function (group) {
      const gEl = document.createElement('div');
      gEl.className = 'modal-relative-group';

      const gTitle = document.createElement('div');
      gTitle.className = 'modal-relative-label';
      gTitle.textContent = group.title;
      gEl.appendChild(gTitle);

      const chipRow = document.createElement('div');
      chipRow.className = 'modal-relative-chips';

      group.items.forEach(function (item) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'relative-chip' + (item.cross ? ' is-cross' : '');
        chip.style.setProperty('--branch-color', getBranchColor(item.branchId));

        if (item.cross) {
          const dot = document.createElement('span');
          dot.className = 'relative-chip-dot';
          dot.setAttribute('aria-hidden', 'true');
          chip.appendChild(dot);
        }

        const nameSpan = document.createElement('span');
        nameSpan.className = 'relative-chip-name';
        nameSpan.textContent = item.name || 'Без имени';
        chip.appendChild(nameSpan);

        if (item.note) {
          const noteSpan = document.createElement('span');
          noteSpan.className = 'relative-chip-note';
          noteSpan.textContent = item.note;
          chip.appendChild(noteSpan);
        }

        chip.addEventListener('click', function () {
          navigateToRelative(item.branchId, item.personId);
        });
        chipRow.appendChild(chip);
      });

      gEl.appendChild(chipRow);
      container.appendChild(gEl);
    });

    wrap.hidden = false;
  }

  function truncateTranscriptText(text, limit) {
    if (text.length <= limit) return { preview: text, truncated: false };
    const slice = text.slice(0, limit);
    const minCut = Math.floor(limit * 0.72);
    const lastNl = slice.lastIndexOf('\n');
    const lastSpace = slice.lastIndexOf(' ');
    const cut = lastNl >= minCut ? lastNl : (lastSpace >= minCut ? lastSpace : limit);
    return {
      preview: text.slice(0, cut).replace(/\s+$/, '') + '…',
      truncated: true
    };
  }

  function renderGallerySection(person) {
    const wrap = document.getElementById('modal-gallery-wrap');
    const container = document.getElementById('modal-gallery');
    if (!wrap || !container) return;

    const media = getPersonMedia(person);
    container.innerHTML = '';

    if (!media.length) {
      wrap.hidden = true;
      return;
    }

    const docs = [];
    const photos = [];
    media.forEach(function (item, idx) {
      if (item.kind === 'doc') docs.push({ item: item, idx: idx });
      else photos.push({ item: item, idx: idx });
    });

    if (docs.length) {
      const docsHead = document.createElement('h5');
      docsHead.className = 'gallery-subhead';
      docsHead.textContent = 'Документы и расшифровки (' + docs.length + ')';
      container.appendChild(docsHead);

      const docsList = document.createElement('div');
      docsList.className = 'gallery-docs-list';

      docs.forEach(function (entry) {
        const item = entry.item;
        const idx = entry.idx;
        const tr = item.transcript || null;
        const titleText = (tr && tr.title) || item.caption || 'Скан документа';
        const refText = (tr && tr.ref) || ((tr && tr.title && item.caption && item.caption !== tr.title) ? item.caption : '');

        const card = document.createElement('article');
        card.className = 'gallery-doc-card';

        const previewBtn = document.createElement('button');
        previewBtn.type = 'button';
        previewBtn.className = 'gallery-doc-preview';
        previewBtn.setAttribute('aria-label', 'Увеличить скан: ' + titleText);

        const img = document.createElement('img');
        img.src = withMediaVersion(item.src);
        img.alt = titleText;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.addEventListener('error', function () {
          previewBtn.classList.add('is-broken');
          if (img.parentNode === previewBtn) previewBtn.removeChild(img);
          const fallback = document.createElement('span');
          fallback.className = 'gallery-thumb-fallback';
          fallback.textContent = 'Скан недоступен';
          previewBtn.insertBefore(fallback, previewBtn.firstChild);
        });
        previewBtn.appendChild(img);

        const hint = document.createElement('span');
        hint.className = 'gallery-doc-zoom-hint';
        hint.textContent = 'Увеличить скан';
        previewBtn.appendChild(hint);

        previewBtn.addEventListener('click', function () {
          lastLightboxOpener = previewBtn;
          openLightbox(media, idx);
        });
        card.appendChild(previewBtn);

        const body = document.createElement('div');
        body.className = 'gallery-doc-body';

        const head = document.createElement('div');
        head.className = 'gallery-doc-head';

        const kindBadge = document.createElement('span');
        kindBadge.className = 'gallery-doc-kind-badge';
        kindBadge.textContent = 'Скан документа';
        head.appendChild(kindBadge);

        const titleEl = document.createElement('h6');
        titleEl.className = 'gallery-doc-title';
        titleEl.textContent = titleText;
        head.appendChild(titleEl);

        if (refText) {
          const refEl = document.createElement('p');
          refEl.className = 'gallery-doc-ref';
          refEl.textContent = refText;
          head.appendChild(refEl);
        }

        body.appendChild(head);

        let toggleBtn = null;
        if (tr && tr.text) {
          const fullText = tr.text;
          const shortInfo = truncateTranscriptText(fullText, 360);
          const trBox = document.createElement('div');
          trBox.className = 'gallery-doc-transcript';
          trBox.textContent = shortInfo.preview;
          body.appendChild(trBox);

          if (shortInfo.truncated) {
            let expanded = false;
            toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'gallery-doc-toggle';
            toggleBtn.setAttribute('aria-expanded', 'false');
            toggleBtn.textContent = 'Показать полностью';
            toggleBtn.addEventListener('click', function () {
              expanded = !expanded;
              trBox.textContent = expanded ? fullText : shortInfo.preview;
              toggleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
              toggleBtn.textContent = expanded ? 'Свернуть' : 'Показать полностью';
            });
          }
        }

        const actions = document.createElement('div');
        actions.className = 'gallery-doc-actions';

        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'gallery-doc-open-btn';
        openBtn.textContent = 'Рассмотреть скан (зум)';
        openBtn.addEventListener('click', function () {
          lastLightboxOpener = openBtn;
          openLightbox(media, idx);
        });
        actions.appendChild(openBtn);

        if (toggleBtn) {
          actions.appendChild(toggleBtn);
        }

        body.appendChild(actions);
        card.appendChild(body);
        docsList.appendChild(card);
      });

      container.appendChild(docsList);
    }

    if (photos.length) {
      const photosHead = document.createElement('h5');
      photosHead.className = 'gallery-subhead';
      photosHead.textContent = 'Семейные фотографии (' + photos.length + ')';
      container.appendChild(photosHead);

      const photosGrid = document.createElement('div');
      photosGrid.className = 'gallery-photos-grid';

      photos.forEach(function (entry) {
        const item = entry.item;
        const idx = entry.idx;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gallery-thumb';
        btn.setAttribute('aria-label', 'Открыть: ' + (item.caption || 'Фотография'));

        const frame = document.createElement('div');
        frame.className = 'gallery-thumb-frame';

        const img = document.createElement('img');
        img.src = withMediaVersion(item.src);
        img.alt = item.caption || 'Фотография';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.addEventListener('error', function () {
          btn.classList.add('is-broken');
          if (img.parentNode === frame) frame.removeChild(img);
          const fallback = document.createElement('span');
          fallback.className = 'gallery-thumb-fallback';
          fallback.textContent = 'Фото недоступно';
          frame.appendChild(fallback);
        });
        frame.appendChild(img);

        const badge = document.createElement('span');
        badge.className = 'gallery-kind-badge is-photo';
        badge.textContent = 'Фото';
        frame.appendChild(badge);

        btn.appendChild(frame);

        if (item.caption) {
          const cap = document.createElement('span');
          cap.className = 'gallery-thumb-caption';
          cap.textContent = item.caption;
          btn.appendChild(cap);
        }

        btn.addEventListener('click', function () {
          lastLightboxOpener = btn;
          openLightbox(media, idx);
        });

        photosGrid.appendChild(btn);
      });

      container.appendChild(photosGrid);
    }

    wrap.hidden = false;
  }

  function openPersonModal(branchId, person) {
    const modal = document.getElementById('person-modal');
    if (!modal || !person) return;

    const color = getBranchColor(branchId);
    const header = document.getElementById('modal-header');
    const avatarWrap = document.getElementById('modal-avatar');
    const badgesEl = document.getElementById('modal-badges');
    const nameEl = document.getElementById('modal-person-name');
    const yearsEl = document.getElementById('modal-person-years');
    const metaEl = document.getElementById('modal-meta');
    const detailsEl = document.getElementById('modal-details');
    const linksWrap = document.getElementById('modal-links-wrap');
    const linksList = document.getElementById('modal-links');

    if (header) header.style.setProperty('--branch-color', color);
    modal.style.setProperty('--branch-color', color);

    // Аватар / портрет в шапке модалки
    if (avatarWrap) {
      avatarWrap.innerHTML = '';
      const media = getPersonMedia(person);
      const safePhoto = safeLocalImg(person.photo);
      const avatarNode = makeAvatarEl(person, color, 'is-lg');
      if (safePhoto) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'modal-avatar-btn';
        btn.setAttribute('aria-label', 'Увеличить портрет');
        btn.appendChild(avatarNode);
        btn.addEventListener('click', function () {
          lastLightboxOpener = btn;
          openLightbox(media, 0);
        });
        avatarWrap.appendChild(btn);
      } else {
        avatarWrap.appendChild(avatarNode);
      }
    }

    if (badgesEl) {
      badgesEl.innerHTML = '';
      const chip = document.createElement('span');
      chip.className = 'branch-chip';
      chip.style.setProperty('--branch-color', color);
      chip.textContent = getBranchShortName(branchId);
      badgesEl.appendChild(chip);

      const statusKey = normalizeStatus(person.status);
      const stBadge = document.createElement('span');
      stBadge.className = 'status-badge status-' + statusKey;
      stBadge.textContent = statusLabels[statusKey] || DEFAULT_STATUS_LABELS[statusKey];
      badgesEl.appendChild(stBadge);
    }

    if (nameEl) nameEl.textContent = person.name || 'Без имени';
    if (yearsEl) {
      yearsEl.textContent = person.years || '';
      yearsEl.style.color = color;
    }

    if (metaEl) {
      metaEl.innerHTML = '';
      if (person.place) {
        const d = document.createElement('div');
        const dt = document.createElement('dt');
        dt.textContent = 'Место рождения и жизни';
        const dd = document.createElement('dd');
        dd.textContent = person.place;
        d.appendChild(dt);
        d.appendChild(dd);
        metaEl.appendChild(d);
        metaEl.hidden = false;
      } else {
        metaEl.hidden = true;
      }
    }

    if (detailsEl) {
      detailsEl.textContent = person.details || 'Подробное описание пока дополняется.';
    }

    renderPlacesSection(person);
    renderRelativesSection(branchId, person);
    renderGallerySection(person);

    if (linksWrap && linksList) {
      linksList.innerHTML = '';
      const validLinks = Array.isArray(person.links)
        ? person.links.filter(function (l) { return l && safeUrl(l.url); })
        : [];
      if (validLinks.length) {
        validLinks.forEach(function (l) {
          const href = safeUrl(l.url);
          const li = document.createElement('li');
          const a = document.createElement('a');
          a.href = href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = (l.label || href) + ' ';
          const arrow = document.createElement('span');
          arrow.setAttribute('aria-hidden', 'true');
          arrow.textContent = '↗';
          a.appendChild(arrow);
          li.appendChild(a);
          linksList.appendChild(li);
        });
        linksWrap.hidden = false;
      } else {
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

  /* ---------- Лайтбокс ---------- */

  function computeFittedSize(img, stage) {
    if (!img || !stage) return { w: 0, h: 0 };
    const availW = Math.max(0, stage.clientWidth);
    const availH = Math.max(0, stage.clientHeight);
    let w = 0;
    let h = 0;

    if (img.naturalWidth > 0 && img.naturalHeight > 0 && availW > 0 && availH > 0) {
      const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight, 1);
      w = img.naturalWidth * scale;
      h = img.naturalHeight * scale;
    } else {
      const rect = img.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        w = rect.width;
        h = rect.height;
      }
    }

    if (w > 0 && h > 0) {
      lightboxState.fittedW = w;
      lightboxState.fittedH = h;
    }
    return { w: lightboxState.fittedW, h: lightboxState.fittedH };
  }

  function updateLightboxZoomUi() {
    const zoomValue = document.getElementById('lightbox-zoom-value');
    const zoomOutBtn = document.getElementById('lightbox-zoom-out');
    const zoomInBtn = document.getElementById('lightbox-zoom-in');
    const btn200 = document.getElementById('lightbox-zoom-200');
    const btn300 = document.getElementById('lightbox-zoom-300');
    const btnFit = document.getElementById('lightbox-zoom-fit');

    const pct = lightboxState.fitMode ? 100 : Math.round(lightboxState.zoom * 100);
    if (zoomValue) zoomValue.textContent = pct + '%';
    if (zoomOutBtn) zoomOutBtn.disabled = lightboxState.fitMode || lightboxState.zoom <= 1.01;
    if (zoomInBtn) zoomInBtn.disabled = lightboxState.zoom >= 4.99;

    if (btnFit) btnFit.classList.toggle('is-active', lightboxState.fitMode);
    if (btn200) btn200.classList.toggle('is-active', !lightboxState.fitMode && Math.abs(lightboxState.zoom - 2) < 0.08);
    if (btn300) btn300.classList.toggle('is-active', !lightboxState.fitMode && Math.abs(lightboxState.zoom - 3) < 0.08);
  }

  function applyLightboxZoom(newZoom, focusClientX, focusClientY) {
    const stage = document.getElementById('lightbox-stage');
    const img = document.getElementById('lightbox-img');
    if (!stage || !img) return;

    const clamped = Math.max(1.0, Math.min(5.0, Number(newZoom) || 1));

    if (clamped <= 1.01) {
      lightboxState.fitMode = true;
      lightboxState.zoom = 1;
      lightboxPanState.active = false;
      stage.classList.remove('is-zoomed', 'is-panning');
      img.style.width = '';
      img.style.height = '';
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
      updateLightboxZoomUi();
      requestAnimationFrame(function () {
        if (lightboxState.fitMode) computeFittedSize(img, stage);
      });
      return;
    }

    if (lightboxState.fitMode || !lightboxState.fittedW || !lightboxState.fittedH) {
      computeFittedSize(img, stage);
    }
    if (!lightboxState.fittedW || !lightboxState.fittedH) return;

    const stageRect = stage.getBoundingClientRect();
    const imgRect = img.getBoundingClientRect();
    const hasPoint = typeof focusClientX === 'number' && typeof focusClientY === 'number';
    const anchorX = hasPoint ? (focusClientX - stageRect.left) : (stage.clientWidth / 2);
    const anchorY = hasPoint ? (focusClientY - stageRect.top) : (stage.clientHeight / 2);
    const focusX = hasPoint ? focusClientX : (stageRect.left + anchorX);
    const focusY = hasPoint ? focusClientY : (stageRect.top + anchorY);

    const relX = imgRect.width > 0 ? Math.max(0, Math.min(1, (focusX - imgRect.left) / imgRect.width)) : 0.5;
    const relY = imgRect.height > 0 ? Math.max(0, Math.min(1, (focusY - imgRect.top) / imgRect.height)) : 0.5;

    const targetW = Math.round(lightboxState.fittedW * clamped);
    const targetH = Math.round(lightboxState.fittedH * clamped);

    lightboxState.fitMode = false;
    lightboxState.zoom = clamped;
    stage.classList.add('is-zoomed');
    img.style.width = targetW + 'px';
    img.style.height = 'auto';

    stage.scrollLeft = Math.max(0, Math.round(relX * targetW - anchorX));
    stage.scrollTop = Math.max(0, Math.round(relY * targetH - anchorY));
    updateLightboxZoomUi();
  }

  function syncLightboxTranscriptPanel() {
    const panel = document.getElementById('lightbox-transcript-panel');
    const btn = document.getElementById('lightbox-transcript-btn');
    const current = lightboxState.items[lightboxState.index];
    const hasTranscript = Boolean(current && current.transcript);

    if (btn) {
      btn.hidden = !hasTranscript;
      btn.setAttribute('aria-pressed', (hasTranscript && lightboxState.transcriptOpen) ? 'true' : 'false');
      btn.classList.toggle('is-active', hasTranscript && lightboxState.transcriptOpen);
    }
    if (panel) {
      panel.hidden = !(hasTranscript && lightboxState.transcriptOpen);
    }
  }

  function renderLightboxItem() {
    const img = document.getElementById('lightbox-img');
    const caption = document.getElementById('lightbox-caption');
    const counter = document.getElementById('lightbox-counter');
    const prevBtn = document.getElementById('lightbox-prev-btn');
    const nextBtn = document.getElementById('lightbox-next-btn');
    const stage = document.getElementById('lightbox-stage');
    const openRaw = document.getElementById('lightbox-open-raw');
    const trTitle = document.getElementById('lightbox-transcript-title');
    const trRef = document.getElementById('lightbox-transcript-ref');
    const trText = document.getElementById('lightbox-transcript-text');

    const items = lightboxState.items;
    if (!items.length) return;

    const current = items[lightboxState.index];
    lightboxState.zoom = 1;
    lightboxState.fitMode = true;
    lightboxState.fittedW = 0;
    lightboxState.fittedH = 0;
    lightboxPanState.active = false;

    if (stage) {
      stage.classList.remove('is-zoomed', 'is-panning');
      stage.scrollTop = 0;
      stage.scrollLeft = 0;
    }

    if (img) {
      img.style.width = '';
      img.style.height = '';
      img.src = withMediaVersion(current.src);
      img.alt = current.caption || (current.kind === 'doc' ? 'Скан документа' : 'Фотография');
    }

    if (openRaw) {
      const rawHref = safeLocalImg(current.src);
      if (rawHref) {
        openRaw.href = withMediaVersion(rawHref);
        openRaw.hidden = false;
      } else {
        openRaw.removeAttribute('href');
        openRaw.hidden = true;
      }
    }

    if (caption) {
      const kindPrefix = current.kind === 'doc' ? 'Скан документа' : 'Фотография';
      caption.textContent = current.caption || (current.transcript && current.transcript.title) || kindPrefix;
    }

    if (counter) {
      counter.textContent = (lightboxState.index + 1) + ' / ' + items.length;
    }

    const showNav = items.length > 1;
    if (prevBtn) prevBtn.hidden = !showNav;
    if (nextBtn) nextBtn.hidden = !showNav;

    const tr = current.transcript || null;
    if (trTitle) {
      trTitle.textContent = tr && tr.title ? tr.title : (current.caption || 'Расшифровка документа');
    }
    if (trRef) {
      const refVal = tr && tr.ref ? tr.ref : '';
      trRef.textContent = refVal;
      trRef.hidden = !refVal;
    }
    if (trText) {
      trText.textContent = tr && tr.text ? tr.text : '';
    }

    lightboxState.transcriptOpen = Boolean(tr && current.kind === 'doc' && window.innerWidth > 960);
    syncLightboxTranscriptPanel();
    updateLightboxZoomUi();
  }

  function openLightbox(items, startIndex) {
    const lb = document.getElementById('lightbox-modal');
    if (!lb || !Array.isArray(items) || !items.length) return;

    lightboxState.items = items;
    lightboxState.index = Math.max(0, Math.min(items.length - 1, startIndex || 0));
    renderLightboxItem();

    lb.hidden = false;

    const img = document.getElementById('lightbox-img');
    const stage = document.getElementById('lightbox-stage');
    if (img && stage) {
      requestAnimationFrame(function () {
        if (lightboxState.fitMode && img.complete && img.naturalWidth > 0) {
          computeFittedSize(img, stage);
        }
      });
    }

    const closeBtn = lb.querySelector('.lightbox-close-btn');
    if (closeBtn) closeBtn.focus();
  }

  function closeLightbox() {
    const lb = document.getElementById('lightbox-modal');
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    lightboxPanState.active = false;
    lightboxState.fitMode = true;
    lightboxState.zoom = 1;
    lightboxState.fittedW = 0;
    lightboxState.fittedH = 0;
    lightboxState.transcriptOpen = false;

    const stage = document.getElementById('lightbox-stage');
    if (stage) {
      stage.classList.remove('is-zoomed', 'is-panning');
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
    }
    const panel = document.getElementById('lightbox-transcript-panel');
    if (panel) panel.hidden = true;
    const img = document.getElementById('lightbox-img');
    if (img) {
      img.style.width = '';
      img.style.height = '';
      img.src = '';
    }
    if (lastLightboxOpener && typeof lastLightboxOpener.focus === 'function') {
      lastLightboxOpener.focus();
    }
    lastLightboxOpener = null;
  }

  function stepLightbox(delta) {
    const total = lightboxState.items.length;
    if (total <= 1) return;
    lightboxState.index = (lightboxState.index + delta + total) % total;
    renderLightboxItem();
    const img = document.getElementById('lightbox-img');
    const stage = document.getElementById('lightbox-stage');
    if (img && stage) {
      requestAnimationFrame(function () {
        if (lightboxState.fitMode && img.complete && img.naturalWidth > 0) {
          computeFittedSize(img, stage);
        }
      });
    }
  }

  function bindModalEvents() {
    const modal = document.getElementById('person-modal');
    const lb = document.getElementById('lightbox-modal');

    if (modal) {
      modal.querySelectorAll('[data-modal-close]').forEach(function (el) {
        el.addEventListener('click', closePersonModal);
      });
    }

    if (lb) {
      lb.querySelectorAll('[data-lightbox-close]').forEach(function (el) {
        el.addEventListener('click', closeLightbox);
      });
      const prevBtn = document.getElementById('lightbox-prev-btn');
      const nextBtn = document.getElementById('lightbox-next-btn');
      const zoomOutBtn = document.getElementById('lightbox-zoom-out');
      const zoomInBtn = document.getElementById('lightbox-zoom-in');
      const zoom200Btn = document.getElementById('lightbox-zoom-200');
      const zoom300Btn = document.getElementById('lightbox-zoom-300');
      const zoomFitBtn = document.getElementById('lightbox-zoom-fit');
      const transcriptBtn = document.getElementById('lightbox-transcript-btn');
      const stage = document.getElementById('lightbox-stage');
      const img = document.getElementById('lightbox-img');

      if (prevBtn) prevBtn.addEventListener('click', function () { stepLightbox(-1); });
      if (nextBtn) nextBtn.addEventListener('click', function () { stepLightbox(1); });
      if (zoomOutBtn) zoomOutBtn.addEventListener('click', function () { applyLightboxZoom(lightboxState.zoom / 1.35); });
      if (zoomInBtn) zoomInBtn.addEventListener('click', function () { applyLightboxZoom(lightboxState.zoom * 1.35); });
      if (zoom200Btn) zoom200Btn.addEventListener('click', function () { applyLightboxZoom(2); });
      if (zoom300Btn) zoom300Btn.addEventListener('click', function () { applyLightboxZoom(3); });
      if (zoomFitBtn) zoomFitBtn.addEventListener('click', function () { applyLightboxZoom(1); });

      if (transcriptBtn) {
        transcriptBtn.addEventListener('click', function () {
          lightboxState.transcriptOpen = !lightboxState.transcriptOpen;
          syncLightboxTranscriptPanel();
          if (img && stage && lightboxState.fitMode) {
            requestAnimationFrame(function () {
              computeFittedSize(img, stage);
            });
          }
        });
      }

      if (img && stage) {
        img.addEventListener('load', function () {
          if (lightboxState.fitMode && !lb.hidden) {
            computeFittedSize(img, stage);
          }
        });

        img.addEventListener('dblclick', function (e) {
          e.preventDefault();
          if (lightboxState.zoom < 2.2) {
            applyLightboxZoom(2.5, e.clientX, e.clientY);
          } else {
            applyLightboxZoom(1);
          }
        });
      }

      if (stage) {
        stage.addEventListener('wheel', function (e) {
          if (lb.hidden) return;
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.2 : (1 / 1.2);
          applyLightboxZoom(lightboxState.zoom * factor, e.clientX, e.clientY);
        }, { passive: false });

        stage.addEventListener('pointerdown', function (e) {
          if (lightboxState.fitMode) return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          lightboxPanState.active = true;
          lightboxPanState.pointerId = e.pointerId;
          lightboxPanState.startX = e.clientX;
          lightboxPanState.startY = e.clientY;
          lightboxPanState.startScrollLeft = stage.scrollLeft;
          lightboxPanState.startScrollTop = stage.scrollTop;
          stage.classList.add('is-panning');
          try {
            stage.setPointerCapture(e.pointerId);
          } catch (_) {}
        });

        stage.addEventListener('pointermove', function (e) {
          if (!lightboxPanState.active || e.pointerId !== lightboxPanState.pointerId) return;
          e.preventDefault();
          const dx = e.clientX - lightboxPanState.startX;
          const dy = e.clientY - lightboxPanState.startY;
          stage.scrollLeft = lightboxPanState.startScrollLeft - dx;
          stage.scrollTop = lightboxPanState.startScrollTop - dy;
        });

        const endPan = function (e) {
          if (!lightboxPanState.active) return;
          if (e && e.pointerId !== undefined && e.pointerId !== lightboxPanState.pointerId) return;
          const pid = lightboxPanState.pointerId;
          lightboxPanState.active = false;
          lightboxPanState.pointerId = null;
          stage.classList.remove('is-panning');
          if (pid !== null) {
            try {
              stage.releasePointerCapture(pid);
            } catch (_) {}
          }
        };

        stage.addEventListener('pointerup', endPan);
        stage.addEventListener('pointercancel', endPan);
      }

      window.addEventListener('resize', function () {
        if (!lb.hidden && lightboxState.fitMode && img && stage) {
          computeFittedSize(img, stage);
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      const lbOpen = lb && !lb.hidden;
      if (lbOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeLightbox();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepLightbox(-1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepLightbox(1);
          return;
        }
        if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          applyLightboxZoom(lightboxState.zoom * 1.35);
          return;
        }
        if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          applyLightboxZoom(lightboxState.zoom / 1.35);
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          applyLightboxZoom(1);
          return;
        }
        return;
      }

      if (e.key === 'Escape' && modal && !modal.hidden) {
        closePersonModal();
      }
    });
  }

  /* ---------- 5. Ссылки на архивы ---------- */

  const linksState = {
    query: ''
  };

  function bindLinksControls() {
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
      if (item.branch !== state.activeBranch) return false;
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

  function renderQuestions() {
    const gridEl = document.getElementById('questions-grid');
    if (!gridEl || !branches.length) return;

    gridEl.innerHTML = branches.map(function (b) {
      const color = getBranchColor(b.id);
      const active = state.activeBranch === b.id;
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
        ' aria-labelledby="global-branch-tab-' + escapeHtml(b.id) + '"' +
        ' style="--branch-color:' + escapeHtml(color) + '"' +
        (active ? '' : ' hidden') + '>' +
        '<h3 class="questions-branch-heading">' + escapeHtml(b.name) + '</h3>' +
        '<div class="questions-panel-inner">' + cardsHtml + '</div>' +
      '</div>';
    }).join('');
  }

  function renderQuestionsSection() {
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
        selectGlobalBranch(branchId);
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
        selectGlobalBranch(branchId);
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
  renderGlobalBranchTabs();
  initLeafletMap();
  bindMapControls();
  renderBranchesSection();
  bindShareButtons();
  renderTreeSection();
  bindModalEvents();
  bindLinksControls();
  renderQuestionsSection();
  renderGlossarySection();
  selectGlobalBranch(defaultBranchId);
  initActiveNavObserver();
  applyUrlAnchor();
  window.addEventListener('hashchange', applyUrlAnchor);
})();
