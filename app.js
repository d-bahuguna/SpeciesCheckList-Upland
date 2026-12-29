// Species Checklist PWA - Application Logic (CSP-compliant external script)

// Theme toggle
(function(){
  const t = document.querySelector('[data-theme-toggle]');
  const r = document.documentElement;
  let d = matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light';
  r.setAttribute('data-theme', d);
  function updateIcon(){
    if (!t) return;
    t.innerHTML = d === 'dark'
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    t.setAttribute('aria-label', 'Switch to ' + (d === 'dark' ? 'light' : 'dark') + ' mode');
  }
  updateIcon();
  if (t) {
    t.addEventListener('click', () => {
      d = d === 'dark' ? 'light' : 'dark';
      r.setAttribute('data-theme', d);
      updateIcon();
    });
  }
})();

// Taxonomic synonym search & filter with screen reader announcements
function normSearch(s){
  return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function getRowSearchText(row){
  const dc = row.dataset.common || '';
  const ds = row.dataset.scientific || '';
  const commonLbl = row.querySelector('.col-common label');
  const commonInp = row.querySelector('.col-common input[id^="cn-"]');
  const sciSpan = row.querySelector('.col-scientific .sci-name');
  const sciInp = row.querySelector('.col-scientific input[id^="sn-"]');
  const cText = commonLbl ? commonLbl.textContent : (commonInp ? commonInp.value : '');
  const sText = sciSpan ? sciSpan.textContent : (sciInp ? sciInp.value : '');
  return normSearch(dc + ' ' + ds + ' ' + cText + ' ' + sText);
}

function applyFilters(announce){
  const searchEl = document.getElementById('species-search');
  const q = normSearch(searchEl ? searchEl.value : '');
  const activeBtn = document.querySelector('.filter-btn.active');
  const f = activeBtn ? activeBtn.dataset.filter : 'all';
  const rows = Array.from(document.querySelectorAll('.species-table tbody tr'));
  let visibleCount = 0;

  rows.forEach(function(row){
    const cb = row.querySelector('input[type="checkbox"]');
    const matchesSearch = !q || getRowSearchText(row).includes(q);
    let matchesFilter = true;
    if (cb) {
      if (f === 'checked') matchesFilter = cb.checked;
      else if (f === 'unchecked') matchesFilter = !cb.checked;
    }
    const visible = matchesSearch && matchesFilter;
    row.classList.toggle('is-hidden', !visible);
    if (visible) visibleCount++;
  });

  if (announce) {
    const statusEl = document.getElementById('filter-status');
    if (statusEl) {
      statusEl.textContent = visibleCount + ' of ' + rows.length + ' species rows shown.';
    }
  }
}

const searchInput = document.getElementById('species-search');
if (searchInput) {
  searchInput.addEventListener('input', function(){
    applyFilters(true);
  });
}

document.querySelectorAll('.filter-btn').forEach(function(btn){
  btn.addEventListener('click', function(){
    document.querySelectorAll('.filter-btn').forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
    this.classList.add('active');
    this.setAttribute('aria-pressed', 'true');
    applyFilters(true);
  });
});

// Click-to-toggle ergonomics on .col-scientific without duplicate <label for>
document.querySelectorAll('.species-table tbody').forEach(function(tbody){
  tbody.addEventListener('click', function(e){
    const sciCell = e.target.closest('.col-scientific');
    if (!sciCell) return;
    if (e.target.closest('input, select, a, button')) return;
    const row = sciCell.closest('tr');
    const cb = row ? row.querySelector('input[type="checkbox"]') : null;
    if (cb) cb.click();
  });
});

// Keyboard-accessible column sorting with aria-sort
document.querySelectorAll('th.sortable .th-sort-btn').forEach(function(btn){
  btn.addEventListener('click', function(){
    const th = this.closest('th.sortable');
    if (!th) return;
    const tableId = th.dataset.table;
    const col = th.dataset.col;
    const tbody = document.querySelector('#' + tableId + ' tbody');
    if (!tbody) return;
    const rows = Array.from(tbody.querySelectorAll('tr'));
    const isAsc = th.classList.contains('asc');

    document.querySelectorAll('#' + tableId + ' th.sortable').forEach(h => {
      h.classList.remove('asc', 'desc');
      h.setAttribute('aria-sort', 'none');
    });

    rows.sort(function(a, b){
      const av = a.dataset[col] || '';
      const bv = b.dataset[col] || '';
      return isAsc ? bv.localeCompare(av) : av.localeCompare(bv);
    });

    th.classList.add(isAsc ? 'desc' : 'asc');
    th.setAttribute('aria-sort', isAsc ? 'descending' : 'ascending');
    rows.forEach(r => tbody.appendChild(r));
  });
});

// Pure-JS Offline PDF 1.4 Generator (US Letter 612x792 pt, Type1 fonts, exact xref)
function sanitizeWinAnsi(str){
  return String(str == null ? '' : str)
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2022\u00b7]/g, '*')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u00b1/g, '+/-')
    .replace(/\u2192/g, '->')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, '');
}

function pdfEsc(str){
  return sanitizeWinAnsi(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function approxTextWidth(str, fontSize, isBold){
  const s = sanitizeWinAnsi(str);
  const scale = fontSize * (isBold ? 1.04 : 1.0);
  let w = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ('iIljtfr.,;:\'"!| '.includes(ch)) w += 0.28 * scale;
    else if ('MWmwQGOD@#%'.includes(ch)) w += 0.76 * scale;
    else if (ch >= 'A' && ch <= 'Z') w += 0.65 * scale;
    else w += 0.52 * scale;
  }
  return w;
}

function wrapPdfText(text, maxWidthPt, fontSize, isBold){
  const clean = sanitizeWinAnsi(text).replace(/\r\n/g, '\n');
  if (!clean.trim()) return [];
  const lines = [];
  clean.split('\n').forEach(para => {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      return;
    }
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = cur + ' ' + words[i];
      if (approxTextWidth(candidate, fontSize, isBold) <= maxWidthPt) {
        cur = candidate;
      } else {
        lines.push(cur);
        cur = words[i];
      }
    }
    if (cur) lines.push(cur);
  });
  return lines;
}

function buildPdfBytes(pageStreams){
  const objects = [];
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5: F3 Helvetica-Oblique
  const pageCount = pageStreams.length;
  const kidRefs = [];
  for (let p = 0; p < pageCount; p++) {
    kidRefs.push((6 + p * 2) + ' 0 R');
  }
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push('<< /Type /Pages /Kids [ ' + kidRefs.join(' ') + ' ] /Count ' + pageCount + ' >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');

  for (let p = 0; p < pageCount; p++) {
    const streamStr = pageStreams[p];
    const pageObjId = 6 + p * 2;
    const contentObjId = pageObjId + 1;
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ' + contentObjId + ' 0 R >>'
    );
    objects.push(
      '<< /Length ' + streamStr.length + ' >>\nstream\n' + streamStr + '\nendstream'
    );
  }

  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets = [];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(out.length);
    out += (i + 1) + ' 0 obj\n' + objects[i] + '\nendobj\n';
  }
  const xrefOffset = out.length;
  out += 'xref\n0 ' + (objects.length + 1) + '\n';
  out += '0000000000 65535 f \n';
  for (let i = 0; i < offsets.length; i++) {
    out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  out += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefOffset + '\n%%EOF\n';

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) {
    bytes[i] = out.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function collectSpeciesForPdf(stateObj){
  const covShortLabels = {
    '1': '1 (<1%)',
    '2': '2 (1-5%)',
    '3': '3 (5-25%)',
    '4': '4 (>25%)'
  };
  const spState = Object.assign({}, (stateObj && stateObj.species) || {});
  if (spState['sp-ribes-spp-shrub']) {
    const leg = spState['sp-ribes-spp-shrub'];
    const cur = spState['sp-ribes-spp'] || { checked: false, coverage: '' };
    spState['sp-ribes-spp'] = {
      checked: !!(cur.checked || leg.checked),
      coverage: cur.coverage || leg.coverage || ''
    };
  }
  const customState = (stateObj && stateObj.custom) || {};
  const dynList = Array.isArray(stateObj && stateObj.dynamicCustom) ? stateObj.dynamicCustom : [];

  const sections = [
    { key: 'herbs', title: 'Herbs & Dwarf Shrubs', tableId: 'table-herbs', hasCov: true, fill: '0.91 0.94 0.89' },
    { key: 'shrubs', title: 'Shrubs', tableId: 'table-shrubs', hasCov: true, fill: '0.89 0.93 0.86' },
    { key: 'trees', title: 'Trees', tableId: 'table-trees', hasCov: false, fill: '0.86 0.91 0.84' }
  ];

  return sections.map(sec => {
    const rows = [];
    document.querySelectorAll('#' + sec.tableId + ' tbody tr').forEach(tr => {
      if (tr.dataset.dynamicCustom === 'true') return;
      const cb = tr.querySelector('input[type="checkbox"]');
      if (!cb) return;
      const entry = spState[cb.id];
      const checked = !!(entry && entry.checked);
      const covVal = (entry && entry.coverage) || '';
      const covText = covShortLabels[covVal] || covVal;

      if (tr.dataset.custom === 'true') {
        const suffix = cb.id.replace(/^sp-/, '');
        const common = (customState['cn-' + suffix] || '').trim();
        const sci = (customState['sn-' + suffix] || '').trim();
        if (!checked && !common && !sci) return;
        rows.push({
          checked,
          common: common || '(Custom Species)',
          sci,
          cov: covText
        });
      } else {
        const lbl = tr.querySelector('.col-common label');
        const sciSpan = tr.querySelector('.col-scientific .sci-name');
        rows.push({
          checked,
          common: lbl ? lbl.textContent.trim() : '',
          sci: sciSpan ? sciSpan.textContent.trim() : '',
          cov: covText
        });
      }
    });

    dynList.filter(d => d && d.section === sec.key).forEach(d => {
      const cbId = 'sp-' + sec.key + '-custom-' + d.idx;
      const suffix = sec.key + '-custom-' + d.idx;
      const entry = spState[cbId];
      const checked = !!(entry && entry.checked);
      const covVal = (entry && entry.coverage) || '';
      const covText = covShortLabels[covVal] || covVal;
      const common = (customState['cn-' + suffix] || '').trim();
      const sci = (customState['sn-' + suffix] || '').trim();
      if (!checked && !common && !sci) return;
      rows.push({
        checked,
        common: common || '(Custom Species)',
        sci,
        cov: covText
      });
    });

    return { title: sec.title, hasCov: sec.hasCov, fill: sec.fill, rows };
  });
}

function exportSurveyPDF(stateOverride){
  const isDraft = !!stateOverride;
  const state = stateOverride || captureState();
  const meta = (state && state.meta) || {};
  const compactToggle = document.getElementById('toggle-compact-print');
  const compactOnly = compactToggle ? compactToggle.checked : true;

  const regionLabels = {
    northern: 'Northern Wisconsin',
    'central-southern': 'Central & Southern Wisconsin',
    both: 'Both'
  };
  const standId = (meta['stand-id'] || '').trim();
  const dateStr = (meta['survey-date'] || '').trim();
  const countyStr = (meta['county'] || '').trim();
  const regStr = regionLabels[meta['region']] || (meta['region'] || '');
  const regNumStr = meta['region-number'] ? ('Region ' + meta['region-number']) : '';
  const regionCombined = [regStr, regNumStr].filter(Boolean).join(' - ');
  const coverType = (meta['cover-type'] || '').trim();
  const habitatType = (meta['habitat-type'] || '').trim();
  const collectedBy = (meta['collected-by'] || '').trim();
  const gpsLocation = (meta['location'] || '').trim();
  const siteNotes = (meta['site-notes'] || '').trim();

  const pages = [[]];
  let y = 752;
  const LEFT = 40;
  const WIDTH = 532;
  const BOTTOM_LIMIT = 50;

  function cmds(){
    return pages[pages.length - 1];
  }
  function pushCmd(s){
    cmds().push(s);
  }
  function newPage(){
    pages.push([]);
    y = 752;
  }
  function ensureSpace(pt){
    if (y - pt < BOTTOM_LIMIT) newPage();
  }
  function drawRect(x, bottomY, w, h, rgb){
    pushCmd(rgb + ' rg ' + x + ' ' + bottomY + ' ' + w + ' ' + h + ' re f');
  }
  function drawStrokeRect(x, bottomY, w, h, rgb, lw){
    pushCmd((lw || 0.6) + ' w ' + rgb + ' RG ' + x + ' ' + bottomY + ' ' + w + ' ' + h + ' re S');
  }
  function drawLine(x1, y1, x2, y2, rgb, lw){
    pushCmd((lw || 0.5) + ' w ' + rgb + ' RG ' + x1 + ' ' + y1 + ' m ' + x2 + ' ' + y2 + ' l S');
  }
  function drawText(x, baseY, font, size, rgb, text){
    pushCmd('BT /' + font + ' ' + size + ' Tf ' + rgb + ' rg 1 0 0 1 ' + x + ' ' + baseY + ' Tm (' + pdfEsc(text) + ') Tj ET');
  }

  // 1. Header Banner
  drawRect(LEFT, y - 44, WIDTH, 44, '0.18 0.42 0.13');
  drawText(LEFT + 12, y - 19, 'F2', 14, '1 1 1', 'Species Checklist for Field Use - Upland Survey');
  drawText(LEFT + 12, y - 34, 'F1', 8.5, '0.88 0.94 0.86', 'Field Survey Form  |  Common & Scientific Names  |  Wisconsin Kotar Habitat Type System');
  y -= 56;

  // 2. Field Site Identification Block
  const metaPairs = [
    ['Stand ID', standId || '-'],
    ['Date', dateStr || '-'],
    ['County', countyStr || '-'],
    ['Region', regionCombined || '-'],
    ['Cover Type', coverType || '-'],
    ['Habitat Type', habitatType || '-'],
    ['Collected By', collectedBy || '-'],
    ['GPS Location', gpsLocation || '-']
  ];
  const noteLines = siteNotes ? wrapPdfText(siteNotes, WIDTH - 20, 8.5, false) : [];
  const metaRowsCount = Math.ceil(metaPairs.length / 2);
  const metaBoxH = 22 + metaRowsCount * 22 + (noteLines.length ? (16 + noteLines.length * 11) : 0);

  ensureSpace(metaBoxH + 8);
  const boxTop = y;
  drawRect(LEFT, boxTop - metaBoxH, WIDTH, metaBoxH, '0.97 0.98 0.96');
  drawStrokeRect(LEFT, boxTop - metaBoxH, WIDTH, metaBoxH, '0.62 0.72 0.59', 0.8);
  drawText(LEFT + 10, boxTop - 15, 'F2', 10, '0.18 0.42 0.13', 'FIELD SITE IDENTIFICATION');
  drawLine(LEFT + 10, boxTop - 19, LEFT + WIDTH - 10, boxTop - 19, '0.83 0.91 0.81', 0.8);

  let my = boxTop - 31;
  for (let r = 0; r < metaRowsCount; r++) {
    const leftItem = metaPairs[r * 2];
    const rightItem = metaPairs[r * 2 + 1];
    if (leftItem) {
      drawText(LEFT + 10, my, 'F2', 7, '0.35 0.39 0.31', leftItem[0].toUpperCase());
      drawText(LEFT + 10, my - 10, 'F1', 9, '0.12 0.14 0.09', wrapPdfText(leftItem[1], 246, 9, false)[0] || '-');
    }
    if (rightItem) {
      drawText(LEFT + 272, my, 'F2', 7, '0.35 0.39 0.31', rightItem[0].toUpperCase());
      drawText(LEFT + 272, my - 10, 'F1', 9, '0.12 0.14 0.09', wrapPdfText(rightItem[1], 246, 9, false)[0] || '-');
    }
    my -= 22;
  }
  if (noteLines.length > 0) {
    drawText(LEFT + 10, my, 'F2', 7, '0.35 0.39 0.31', 'STAND NOTES / SITE OBSERVATIONS');
    let ny = my - 10;
    noteLines.forEach(line => {
      drawText(LEFT + 10, ny, 'F1', 8.5, '0.12 0.14 0.09', line);
      ny -= 11;
    });
  }
  y = boxTop - metaBoxH - 12;

  // 3. Species Tables
  const sections = collectSpeciesForPdf(state);
  let totalChecked = 0;
  sections.forEach(s => { totalChecked += s.rows.filter(r => r.checked).length; });

  if (compactOnly && totalChecked === 0) {
    ensureSpace(26);
    drawRect(LEFT, y - 22, WIDTH, 22, '0.96 0.97 0.95');
    drawStrokeRect(LEFT, y - 22, WIDTH, 22, '0.78 0.81 0.75', 0.5);
    drawText(LEFT + 10, y - 14, 'F1', 9, '0.35 0.39 0.31', 'No species checked on this survey.');
    y -= 30;
  }

  sections.forEach(sec => {
    const printRows = compactOnly ? sec.rows.filter(r => r.checked) : sec.rows;
    if (compactOnly && printRows.length === 0) return;

    function drawSectionTableHeader(){
      drawRect(LEFT, y - 16, WIDTH, 16, '0.93 0.95 0.92');
      drawLine(LEFT, y - 16, LEFT + WIDTH, y - 16, '0.62 0.72 0.59', 0.6);
      drawText(LEFT + 6, y - 11, 'F2', 7.5, '0.25 0.29 0.22', 'PRES');
      drawText(LEFT + 44, y - 11, 'F2', 7.5, '0.25 0.29 0.22', 'COMMON NAME');
      drawText(LEFT + 224, y - 11, 'F2', 7.5, '0.25 0.29 0.22', 'SCIENTIFIC NAME');
      if (sec.hasCov) {
        drawText(LEFT + 446, y - 11, 'F2', 7.5, '0.25 0.29 0.22', 'COVERAGE');
      }
      y -= 16;
    }

    ensureSpace(44);
    drawRect(LEFT, y - 20, WIDTH, 20, sec.fill);
    drawStrokeRect(LEFT, y - 20, WIDTH, 20, '0.62 0.72 0.59', 0.6);
    drawText(LEFT + 8, y - 13, 'F2', 10, '0.18 0.42 0.13', sec.title);
    const checkedInSec = sec.rows.filter(r => r.checked).length;
    const countLabel = compactOnly ? (checkedInSec + ' checked') : (printRows.length + ' species (' + checkedInSec + ' checked)');
    drawText(LEFT + WIDTH - 125, y - 13, 'F2', 8, '0.18 0.42 0.13', countLabel);
    y -= 20;
    drawSectionTableHeader();

    printRows.forEach(row => {
      const commonLines = wrapPdfText(row.common, 172, 8.5, false);
      const sciLines = wrapPdfText(row.sci, sec.hasCov ? 214 : 296, 8.5, false);
      const maxLines = Math.max(1, commonLines.length, sciLines.length);
      const rowH = Math.max(15, maxLines * 10 + 5);

      if (y - rowH < BOTTOM_LIMIT) {
        newPage();
        drawRect(LEFT, y - 18, WIDTH, 18, sec.fill);
        drawStrokeRect(LEFT, y - 18, WIDTH, 18, '0.62 0.72 0.59', 0.6);
        drawText(LEFT + 8, y - 12, 'F2', 9, '0.18 0.42 0.13', sec.title + ' (continued)');
        y -= 18;
        drawSectionTableHeader();
      }

      if (row.checked) {
        drawRect(LEFT, y - rowH, WIDTH, rowH, '0.88 0.94 0.87');
      }
      drawLine(LEFT, y - rowH, LEFT + WIDTH, y - rowH, '0.84 0.86 0.82', 0.4);
      drawLine(LEFT, y, LEFT, y - rowH, '0.62 0.72 0.59', 0.5);
      drawLine(LEFT + WIDTH, y, LEFT + WIDTH, y - rowH, '0.62 0.72 0.59', 0.5);

      const mark = row.checked ? '[X]' : '[ ]';
      drawText(LEFT + 8, y - 11, row.checked ? 'F2' : 'F1', 8.5, row.checked ? '0.18 0.42 0.13' : '0.35 0.39 0.31', mark);

      for (let li = 0; li < commonLines.length; li++) {
        drawText(LEFT + 44, y - 11 - li * 10, row.checked ? 'F2' : 'F1', 8.5, '0.12 0.14 0.09', commonLines[li]);
      }
      for (let li = 0; li < sciLines.length; li++) {
        drawText(LEFT + 224, y - 11 - li * 10, 'F3', 8.5, '0.25 0.29 0.22', sciLines[li]);
      }
      if (sec.hasCov && row.cov) {
        drawText(LEFT + 446, y - 11, 'F1', 8, '0.12 0.14 0.09', row.cov);
      }
      y -= rowH;
    });

    y -= 10;
  });

  // 4. Kotar Habitat Type Summary Block
  const kotar = typeof window.getKotarSummaryForState === 'function'
    ? window.getKotarSummaryForState(isDraft ? state : null, state)
    : null;

  if (kotar) {
    const kLines = [];
    kLines.push({ font: 'F2', size: 10, rgb: '0.18 0.42 0.13', text: kotar.code + ' - ' + kotar.commonName });
    if (kotar.fullName) {
      wrapPdfText(kotar.fullName, WIDTH - 20, 8.5, false).forEach(t => kLines.push({ font: 'F3', size: 8.5, rgb: '0.35 0.39 0.31', text: t }));
    }
    const scorePart = kotar.totalCount > 0
      ? ('Group ' + kotar.group + ' (' + kotar.groupDesc + ')  |  Match Score: ' + kotar.pct + '% (' + kotar.matchCount + '/' + kotar.totalCount + ' species)')
      : ('Group ' + kotar.group + ' (' + kotar.groupDesc + ')');
    wrapPdfText(scorePart, WIDTH - 20, 8.5, true).forEach(t => kLines.push({ font: 'F2', size: 8.5, rgb: '0.12 0.14 0.09', text: t }));

    if (kotar.matchedCommonNames && kotar.matchedCommonNames.length > 0) {
      wrapPdfText('Key Associated Species Found: ' + kotar.matchedCommonNames.join(', '), WIDTH - 20, 8.5, false)
        .forEach(t => kLines.push({ font: 'F1', size: 8.5, rgb: '0.12 0.14 0.09', text: t }));
    }
    if (kotar.moistureNutrient) {
      wrapPdfText('Moisture / Nutrient: ' + kotar.moistureNutrient, WIDTH - 20, 8.2, false)
        .forEach(t => kLines.push({ font: 'F1', size: 8.2, rgb: '0.22 0.26 0.19', text: t }));
    }
    if (kotar.soil) {
      wrapPdfText('Soils: ' + kotar.soil, WIDTH - 20, 8.2, false)
        .forEach(t => kLines.push({ font: 'F1', size: 8.2, rgb: '0.22 0.26 0.19', text: t }));
    }
    if (kotar.management) {
      wrapPdfText('Silviculture: ' + kotar.management, WIDTH - 20, 8.2, false)
        .forEach(t => kLines.push({ font: 'F1', size: 8.2, rgb: '0.22 0.26 0.19', text: t }));
    }
    if (kotar.overstory) {
      wrapPdfText('Late-Successional / Climax Overstory: ' + kotar.overstory, WIDTH - 20, 8.2, false)
        .forEach(t => kLines.push({ font: 'F1', size: 8.2, rgb: '0.22 0.26 0.19', text: t }));
    }

    const kBoxH = 26 + kLines.length * 11.5;
    ensureSpace(kBoxH + 8);
    const kTop = y;
    drawRect(LEFT, kTop - kBoxH, WIDTH, kBoxH, '0.95 0.98 0.94');
    drawStrokeRect(LEFT, kTop - kBoxH, WIDTH, kBoxH, '0.18 0.42 0.13', 0.9);
    drawText(LEFT + 10, kTop - 15, 'F2', 10, '0.18 0.42 0.13', 'KOTAR HABITAT TYPE SUMMARY');
    drawLine(LEFT + 10, kTop - 19, LEFT + WIDTH - 10, kTop - 19, '0.83 0.91 0.81', 0.8);

    let ky = kTop - 32;
    kLines.forEach(item => {
      drawText(LEFT + 10, ky, item.font, item.size, item.rgb, item.text);
      ky -= 11.5;
    });
    y = kTop - kBoxH - 10;
  }

  // 5. Page Footers (Page X of Y)
  const totalPages = pages.length;
  const leftFooter = [standId ? ('Stand: ' + standId) : '', dateStr ? ('Date: ' + dateStr) : ''].filter(Boolean).join('  |  ') || 'Species Checklist Survey';
  for (let p = 0; p < totalPages; p++) {
    const footerArr = pages[p];
    footerArr.push('0.4 w 0.83 0.85 0.81 RG ' + LEFT + ' 34 m ' + (LEFT + WIDTH) + ' 34 l S');
    footerArr.push('BT /F1 8 Tf 0.35 0.39 0.31 rg 1 0 0 1 ' + LEFT + ' 22 Tm (' + pdfEsc(leftFooter) + ') Tj ET');
    footerArr.push('BT /F1 8 Tf 0.35 0.39 0.31 rg 1 0 0 1 ' + (LEFT + WIDTH - 54) + ' 22 Tm (' + pdfEsc('Page ' + (p + 1) + ' of ' + totalPages) + ') Tj ET');
  }

  const pageStreams = pages.map(arr => arr.join('\n'));
  const pdfBytes = buildPdfBytes(pageStreams);
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const rawSlug = (standId || dateStr || 'export').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  a.href = url;
  a.download = 'species-checklist-' + (rawSlug || 'export') + '.pdf';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  showToast('PDF downloaded!');
}
window.exportSurveyPDF = exportSurveyPDF;

// Print, Download PDF & Compact Print toggle
const downloadPdfBtn = document.getElementById('btn-download-pdf');
if (downloadPdfBtn) {
  downloadPdfBtn.addEventListener('click', function(){
    exportSurveyPDF();
  });
}

const printBtn = document.getElementById('btn-print');
if (printBtn) {
  printBtn.addEventListener('click', function(){
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    let printFired = false;
    const onBeforePrint = () => { printFired = true; };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    window.print();
    if (isStandalone) {
      setTimeout(() => {
        window.removeEventListener('beforeprint', onBeforePrint);
        if (!printFired) {
          showToast('Printing is blocked in standalone app mode. Tap "Download PDF" instead.', 4000);
        }
      }, 350);
    }
  });
}

const compactPrintToggle = document.getElementById('toggle-compact-print');
function syncCompactPrintClass(){
  const isCompact = compactPrintToggle ? compactPrintToggle.checked : true;
  document.body.classList.toggle('print-compact', isCompact);
}
if (compactPrintToggle) {
  compactPrintToggle.addEventListener('change', syncCompactPrintClass);
}
syncCompactPrintClass();

// Clear all
const clearBtn = document.getElementById('btn-clear');
if (clearBtn) {
  clearBtn.addEventListener('click', function(){
    if (confirm('Clear all selections and site information?')) {
      document.querySelectorAll('tr[data-dynamic-custom="true"]').forEach(tr => tr.remove());
      document.querySelectorAll('.species-table input[type="checkbox"]').forEach(c => c.checked = false);
      document.querySelectorAll('.species-table select').forEach(s => s.selectedIndex = 0);
      document.querySelectorAll('input[id^="cn-"], input[id^="sn-"]').forEach(function(el){ el.value = ''; });
      ['stand-id', 'survey-date', 'cover-type', 'habitat-type', 'collected-by', 'location', 'site-notes'].forEach(function(id){
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      ['county', 'region', 'region-number'].forEach(function(id){
        const el = document.getElementById(id);
        if (el) el.selectedIndex = 0;
      });
      const gpsStatus = document.getElementById('gps-status');
      if (gpsStatus) gpsStatus.textContent = '';
      const countyNote = document.getElementById('county-note');
      if (countyNote) countyNote.textContent = '';
      try { localStorage.removeItem(LS_LIVE_KEY); } catch (e) {}
      if (typeof window.syncHTRegionFromForm === 'function') window.syncHTRegionFromForm();
      applyFilters(false);
      updateCounts();
      if (typeof window.updateHTCounter === 'function') window.updateHTCounter();
    }
  });
}

// Export CSV (sanitized + memory-safe Blob URL cleanup)
function csvCell(val){
  let s = String(val == null ? '' : val);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

const exportBtn = document.getElementById('btn-export');
if (exportBtn) {
  exportBtn.addEventListener('click', function(){
    const standId = document.getElementById('stand-id').value || '';
    const date = document.getElementById('survey-date').value || '';
    const county = (document.getElementById('county') && document.getElementById('county').value) || '';
    const coverType = document.getElementById('cover-type').value || '';
    const habitatType = document.getElementById('habitat-type').value || '';
    const collectedBy = document.getElementById('collected-by').value || '';
    const location = document.getElementById('location').value || '';
    const siteNotes = (document.getElementById('site-notes') && document.getElementById('site-notes').value) || '';
    const regionEl = document.getElementById('region');
    const region = regionEl.selectedIndex > 0 ? regionEl.options[regionEl.selectedIndex].text : '';
    const regionNumEl = document.getElementById('region-number');
    const regionNumber = regionNumEl.selectedIndex > 0 ? regionNumEl.options[regionNumEl.selectedIndex].text : '';

    let csv = 'Stand ID,Date,County,Cover Type,Habitat Type,Collected By,Location,Region,Region Number,Site Notes\n';
    csv += [standId, date, county, coverType, habitatType, collectedBy, location, region, regionNumber, siteNotes].map(csvCell).join(',') + '\n\n';
    csv += 'Category,Common Name,Scientific Name,Present,Coverage Class\n';

    const activeFilterBtn = document.querySelector('.filter-btn.active');
    const activeFilter = activeFilterBtn ? activeFilterBtn.dataset.filter : 'all';
    const tables = [['Herbs & Dwarf Shrubs', 'table-herbs'], ['Shrubs', 'table-shrubs'], ['Trees', 'table-trees']];

    tables.forEach(function([cat, tableId]){
      document.querySelectorAll('#' + tableId + ' tbody tr').forEach(function(row){
        const cb = row.querySelector('input[type="checkbox"]');
        if (!cb) return;
        if (row.classList.contains('is-hidden')) return;
        if (activeFilter === 'checked' && !cb.checked) return;

        const commonLabel = row.querySelector('.col-common label');
        const commonInput = row.querySelector('.col-common input[id^="cn-"]');
        const commonName = commonLabel ? commonLabel.textContent.trim() : (commonInput ? commonInput.value.trim() : '');

        const sciSpan = row.querySelector('.col-scientific .sci-name');
        const sciInput = row.querySelector('.col-scientific input[id^="sn-"]');
        const sciName = sciSpan ? sciSpan.textContent.trim() : (sciInput ? sciInput.value.trim() : '');

        if (!commonName && !sciName && !cb.checked) return;
        const sel = row.querySelector('select');
        const cov = sel && sel.selectedIndex > 0 ? sel.options[sel.selectedIndex].text : '';
        csv += [cat, commonName, sciName, cb.checked ? 'Yes' : 'No', cov].map(csvCell).join(',') + '\n';
      });
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'species-checklist-' + (date || 'export') + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

// Dynamic "+ Add Custom Species" rows
function getNextCustomIndex(section){
  let maxIdx = 0;
  document.querySelectorAll('#table-' + section + ' input[id^="sp-' + section + '-custom-"]').forEach(el => {
    const m = el.id.match(/-custom-(\d+)$/);
    if (m) {
      const val = parseInt(m[1], 10);
      if (val > maxIdx) maxIdx = val;
    }
  });
  return maxIdx + 1;
}

function createCustomRow(section, idx){
  const existing = document.getElementById('sp-' + section + '-custom-' + idx);
  if (existing) return existing.closest('tr');
  const tbody = document.querySelector('#table-' + section + ' tbody');
  if (!tbody) return null;

  const tr = document.createElement('tr');
  tr.dataset.custom = 'true';
  tr.dataset.dynamicCustom = 'true';
  tr.dataset.section = section;
  tr.dataset.customIdx = String(idx);

  const tdCb = document.createElement('td');
  tdCb.className = 'cb-cell';
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.name = 'species';
  cb.id = 'sp-' + section + '-custom-' + idx;
  cb.value = 'custom-' + section + '-custom-' + idx;
  cb.setAttribute('aria-label', 'Custom ' + section + ' species ' + idx);
  tdCb.appendChild(cb);
  tr.appendChild(tdCb);

  const tdCom = document.createElement('td');
  tdCom.className = 'col-common';
  const nameRow = document.createElement('div');
  nameRow.className = 'custom-name-row';
  const cnInp = document.createElement('input');
  cnInp.type = 'text';
  cnInp.autocomplete = 'off';
  cnInp.id = 'cn-' + section + '-custom-' + idx;
  cnInp.placeholder = 'Common name';
  cnInp.className = 'custom-species-input';
  cnInp.setAttribute('aria-label', 'Custom ' + section + ' common name ' + idx);
  cnInp.addEventListener('input', saveState);
  nameRow.appendChild(cnInp);

  const rmBtn = document.createElement('button');
  rmBtn.type = 'button';
  rmBtn.className = 'remove-custom-btn';
  rmBtn.setAttribute('aria-label', 'Remove custom ' + section + ' species ' + idx);
  rmBtn.textContent = '✕';
  rmBtn.addEventListener('click', function(){
    tr.remove();
    saveState();
    updateCounts();
    if (typeof window.updateHTCounter === 'function') window.updateHTCounter();
    applyFilters(false);
  });
  nameRow.appendChild(rmBtn);
  tdCom.appendChild(nameRow);
  tr.appendChild(tdCom);

  const tdSci = document.createElement('td');
  tdSci.className = 'col-scientific';
  const snInp = document.createElement('input');
  snInp.type = 'text';
  snInp.autocomplete = 'off';
  snInp.id = 'sn-' + section + '-custom-' + idx;
  snInp.placeholder = 'Scientific name';
  snInp.className = 'custom-species-input custom-scientific-input';
  snInp.setAttribute('aria-label', 'Custom ' + section + ' scientific name ' + idx);
  snInp.addEventListener('input', saveState);
  tdSci.appendChild(snInp);
  tr.appendChild(tdSci);

  if (section !== 'trees') {
    const tdCov = document.createElement('td');
    tdCov.className = 'cov-cell';
    const sel = document.createElement('select');
    sel.id = 'cv-' + section + '-custom-' + idx;
    sel.name = 'coverage-' + section + '-custom-' + idx;
    sel.setAttribute('aria-label', 'Coverage class for custom ' + section + ' species ' + idx);
    [
      ['', 'Select'],
      ['1', '1 – Present/trace <1%'],
      ['2', '2 – Common 1–5%'],
      ['3', '3 – Well represented 5–25%'],
      ['4', '4 – Abundant >25%']
    ].forEach(([val, text]) => {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text;
      sel.appendChild(opt);
    });
    tdCov.appendChild(sel);
    tr.appendChild(tdCov);
  }

  tbody.appendChild(tr);
  return tr;
}

document.querySelectorAll('.add-custom-btn').forEach(btn => {
  btn.addEventListener('click', function(){
    const section = this.dataset.section;
    if (!section) return;
    const idx = getNextCustomIndex(section);
    const tr = createCustomRow(section, idx);
    if (tr) {
      const inp = tr.querySelector('input[id^="cn-"]');
      if (inp) inp.focus();
      saveState();
      if (typeof window.updateHTCounter === 'function') window.updateHTCounter();
    }
  });
});

// Live state & drafts persistence
const LS_LIVE_KEY = 'speciesChecklist_liveState_v1';
const LS_DRAFTS_KEY = 'speciesChecklist_drafts_v1';
const META_FIELD_IDS = ['county', 'region', 'region-number', 'stand-id', 'survey-date', 'cover-type', 'habitat-type', 'collected-by', 'location', 'site-notes'];

function updateCounts(){
  const checks = [...document.querySelectorAll('.species-table input[type="checkbox"]')];
  const total = checks.filter(cb => cb.checked).length;
  const herbs = [...document.querySelectorAll('#table-herbs input[type="checkbox"]:checked')].length;
  const shrubs = [...document.querySelectorAll('#table-shrubs input[type="checkbox"]:checked')].length;
  const trees = [...document.querySelectorAll('#table-trees input[type="checkbox"]:checked')].length;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('count-total', total);
  set('count-herbs', herbs);
  set('count-shrubs', shrubs);
  set('count-trees', trees);
}

function captureState(){
  const state = { meta: {}, species: {}, custom: {}, dynamicCustom: [] };
  META_FIELD_IDS.forEach(id => {
    const el = document.getElementById(id);
    if (el) state.meta[id] = el.value;
  });
  document.querySelectorAll('tr[data-dynamic-custom="true"]').forEach(tr => {
    state.dynamicCustom.push({
      section: tr.dataset.section,
      idx: parseInt(tr.dataset.customIdx, 10)
    });
  });
  document.querySelectorAll('.species-table input[type="checkbox"]').forEach(cb => {
    state.species[cb.id] = { checked: cb.checked };
    const sel = document.getElementById('cv-' + cb.id.replace(/^sp-/, ''));
    if (sel) state.species[cb.id].coverage = sel.value;
  });
  document.querySelectorAll('input[id^="cn-"], input[id^="sn-"]').forEach(el => {
    state.custom[el.id] = el.value;
  });
  return state;
}

function saveState(){
  try { localStorage.setItem(LS_LIVE_KEY, JSON.stringify(captureState())); } catch (e) {}
}

function applyState(state){
  if (!state) return;
  document.querySelectorAll('tr[data-dynamic-custom="true"]').forEach(tr => tr.remove());
  if (Array.isArray(state.dynamicCustom)) {
    state.dynamicCustom.forEach(item => {
      if (item && item.section && item.idx) createCustomRow(item.section, item.idx);
    });
  }
  if (state.meta) {
    META_FIELD_IDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = state.meta[id] !== undefined ? state.meta[id] : '';
    });
  }
  if (state.species) {
    const speciesMap = Object.assign({}, state.species);
    if (speciesMap['sp-ribes-spp-shrub']) {
      const legacy = speciesMap['sp-ribes-spp-shrub'];
      const cur = speciesMap['sp-ribes-spp'] || { checked: false, coverage: '' };
      speciesMap['sp-ribes-spp'] = {
        checked: !!(cur.checked || legacy.checked),
        coverage: cur.coverage || legacy.coverage || ''
      };
    }
    document.querySelectorAll('.species-table input[type="checkbox"]').forEach(cb => {
      const data = speciesMap[cb.id];
      cb.checked = !!(data && data.checked);
      const sel = document.getElementById('cv-' + cb.id.replace(/^sp-/, ''));
      if (sel) sel.value = (data && data.coverage !== undefined) ? data.coverage : '';
    });
  }
  document.querySelectorAll('input[id^="cn-"], input[id^="sn-"]').forEach(el => {
    el.value = (state.custom && state.custom[el.id] !== undefined) ? state.custom[el.id] : '';
  });
  if (typeof window.syncHTRegionFromForm === 'function') window.syncHTRegionFromForm();
  updateCounts();
  if (typeof window.updateHTCounter === 'function') window.updateHTCounter();
}

if (navigator.storage && typeof navigator.storage.persist === 'function') {
  navigator.storage.persist().catch(() => {});
}

(function(){
  try {
    const raw = localStorage.getItem(LS_LIVE_KEY);
    if (raw) applyState(JSON.parse(raw));
  } catch (e) {}
})();

// Two-way checkbox <-> coverage sync + live save
document.addEventListener('change', e => {
  const tableRow = e.target.closest('.species-table tbody tr');
  if (tableRow) {
    const cb = tableRow.querySelector('input[type="checkbox"]');
    const sel = tableRow.querySelector('.cov-cell select');
    if (e.target === cb && cb) {
      if (cb.checked) {
        if (sel && sel.value === '') sel.value = '1';
      } else if (sel) {
        sel.value = '';
      }
    } else if (e.target === sel && sel && cb) {
      if (sel.value !== '' && !cb.checked) cb.checked = true;
    }
  }
  if (e.target.closest('.species-table') || e.target.closest('.site-info-card')) saveState();
  updateCounts();
  if (typeof window.updateHTCounter === 'function') window.updateHTCounter();
});

META_FIELD_IDS.forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', saveState);
});

document.querySelectorAll('input[id^="cn-"], input[id^="sn-"]').forEach(el => {
  el.addEventListener('input', saveState);
});

function getDrafts(){
  try { return JSON.parse(localStorage.getItem(LS_DRAFTS_KEY) || '[]'); } catch (e) { return []; }
}

function saveDrafts(arr){
  localStorage.setItem(LS_DRAFTS_KEY, JSON.stringify(arr));
}

function updateDraftsBadge(){
  const badge = document.getElementById('drafts-badge');
  if (!badge) return;
  const n = getDrafts().length;
  badge.textContent = n ? ` (${n})` : '';
  badge.hidden = !n;
}

const saveBtn = document.getElementById('btn-save-survey');
const saveConfirmModal = document.getElementById('save-confirm-modal');
const saveConfirmMsg = document.getElementById('save-confirm-msg');
const btnSaveUpdate = document.getElementById('btn-save-update');
const btnSaveCopy = document.getElementById('btn-save-copy');
const btnSaveCancel = document.getElementById('btn-save-cancel');
let _pendingSave = null;

if (saveBtn) {
  saveBtn.addEventListener('click', () => {
    const state = captureState();
    const stand = (state.meta['stand-id'] || '').trim();
    const rawDate = state.meta['survey-date'] || '';
    const displayDate = rawDate || new Date().toISOString().slice(0, 10);
    if (!stand) {
      alert('Please enter a Stand ID before saving.');
      document.getElementById('stand-id').focus();
      return;
    }
    const drafts = getDrafts();
    const matchIdx = drafts.findIndex(d => {
      const dStand = ((d.state && d.state.meta && d.state.meta['stand-id']) || '').trim().toLowerCase();
      const dDate = (d.state && d.state.meta && d.state.meta['survey-date']) || '';
      return dStand === stand.toLowerCase() && dDate === rawDate;
    });

    if (matchIdx !== -1 && saveConfirmModal) {
      _pendingSave = { matchIdx, stand, displayDate, state };
      if (saveConfirmMsg) {
        saveConfirmMsg.textContent = 'A saved survey already exists for Stand "' + stand + '" (' + (rawDate || 'no date') + '). Do you want to update the existing survey or save a new copy?';
      }
      if (!saveConfirmModal.open) saveConfirmModal.showModal();
      return;
    }

    drafts.push({ savedAt: Date.now(), label: stand + ' — ' + displayDate, state });
    saveDrafts(drafts);
    updateDraftsBadge();
    showToast('Survey "' + stand + '" saved!');
  });
}

if (btnSaveUpdate) {
  btnSaveUpdate.addEventListener('click', () => {
    if (_pendingSave) {
      const { matchIdx, stand, displayDate, state } = _pendingSave;
      const drafts = getDrafts();
      drafts[matchIdx] = { savedAt: Date.now(), label: stand + ' — ' + displayDate, state };
      saveDrafts(drafts);
      updateDraftsBadge();
      showToast('Survey "' + stand + '" updated!');
      _pendingSave = null;
    }
    if (saveConfirmModal && saveConfirmModal.open) saveConfirmModal.close();
  });
}

if (btnSaveCopy) {
  btnSaveCopy.addEventListener('click', () => {
    if (_pendingSave) {
      const { stand, displayDate, state } = _pendingSave;
      const drafts = getDrafts();
      drafts.push({ savedAt: Date.now(), label: stand + ' — ' + displayDate, state });
      saveDrafts(drafts);
      updateDraftsBadge();
      showToast('Survey "' + stand + '" saved as new copy!');
      _pendingSave = null;
    }
    if (saveConfirmModal && saveConfirmModal.open) saveConfirmModal.close();
  });
}

if (btnSaveCancel) {
  btnSaveCancel.addEventListener('click', () => {
    _pendingSave = null;
    if (saveConfirmModal && saveConfirmModal.open) saveConfirmModal.close();
  });
}

if (saveConfirmModal) {
  saveConfirmModal.addEventListener('click', e => {
    if (e.target === saveConfirmModal) {
      _pendingSave = null;
      saveConfirmModal.close();
    }
  });
}

const draftsBtn = document.getElementById('btn-view-drafts');
const draftsModal = document.getElementById('drafts-modal');
const draftsList = document.getElementById('drafts-list');
const draftsEmpty = document.getElementById('drafts-empty');
const draftsModalClose = document.getElementById('drafts-modal-close');
const deleteAllDraftsBtn = document.getElementById('btn-delete-all-drafts');
const exportAllCsvBtn = document.getElementById('btn-export-all-csv');
const backupJsonBtn = document.getElementById('btn-backup-json');
const restoreJsonBtn = document.getElementById('btn-restore-json');
const restoreJsonInput = document.getElementById('restore-drafts-file');

function renderDrafts(){
  const drafts = getDrafts();
  draftsList.innerHTML = '';
  if (deleteAllDraftsBtn) deleteAllDraftsBtn.classList.toggle('is-hidden', drafts.length === 0);
  if (exportAllCsvBtn) exportAllCsvBtn.classList.toggle('is-hidden', drafts.length === 0);
  if (drafts.length === 0) {
    draftsEmpty.classList.remove('is-hidden');
    return;
  }
  draftsEmpty.classList.add('is-hidden');

  drafts.forEach(function(d, i){
    const standId = (d.state && d.state.meta && d.state.meta['stand-id']) || d.label || 'Untitled Survey';
    const date = (d.state && d.state.meta && d.state.meta['survey-date']) || '';
    const county = (d.state && d.state.meta && d.state.meta['county']) || '';
    const region = (d.state && d.state.meta && d.state.meta['region']) || '';
    const collector = (d.state && d.state.meta && d.state.meta['collected-by']) || '';
    const savedAt = d.savedAt ? new Date(d.savedAt).toLocaleString() : '';
    const checkedCount = d.state && d.state.species
      ? Object.values(d.state.species).filter(function(s){ return s.checked; }).length
      : 0;

    const card = document.createElement('div');
    card.className = 'draft-card';
    card.innerHTML =
      '<div class="draft-card-header">'
      + '<div><div class="draft-card-title">' + escHtml(standId) + '</div>'
      + '<div class="draft-card-meta">'
        + (date ? 'Date: ' + escHtml(date) + '&nbsp;&nbsp;' : '')
        + (county ? 'County: ' + escHtml(county) + '&nbsp;&nbsp;' : '')
        + (region ? 'Region: ' + escHtml(region) + '&nbsp;&nbsp;' : '')
        + (collector ? 'By: ' + escHtml(collector) + '&nbsp;&nbsp;' : '')
        + '<span class="draft-card-count">' + checkedCount + ' species checked</span>'
      + '</div>'
      + (savedAt ? '<div class="draft-card-meta draft-card-saved">Saved: ' + escHtml(savedAt) + '</div>' : '')
      + '</div></div>'
      + '<div class="draft-card-actions">'
      + '<button type="button" class="draft-btn draft-btn-load" data-idx="' + i + '">📂 Load</button>'
      + '<button type="button" class="draft-btn draft-btn-print" data-idx="' + i + '">🖨 Print</button>'
      + '<button type="button" class="draft-btn draft-btn-delete" data-idx="' + i + '">🗑 Delete</button>'
      + '</div>';
    draftsList.appendChild(card);
  });

  draftsList.querySelectorAll('.draft-btn-load').forEach(function(btn){
    btn.addEventListener('click', function(){
      const idx = parseInt(this.dataset.idx, 10);
      const d = getDrafts()[idx];
      if (!d) return;
      if (confirm('Load this survey? Your current unsaved form data will be replaced.')) {
        applyState(d.state);
        closeDraftsModal();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  draftsList.querySelectorAll('.draft-btn-print').forEach(function(btn){
    btn.addEventListener('click', function(){
      const idx = parseInt(this.dataset.idx, 10);
      const d = getDrafts()[idx];
      if (!d) return;
      exportSurveyPDF(d.state);
    });
  });

  draftsList.querySelectorAll('.draft-btn-delete').forEach(function(btn){
    btn.addEventListener('click', function(){
      const idx = parseInt(this.dataset.idx, 10);
      if (confirm('Delete this saved survey? This cannot be undone.')) {
        const drafts = getDrafts();
        drafts.splice(idx, 1);
        saveDrafts(drafts);
        updateDraftsBadge();
        renderDrafts();
      }
    });
  });
}

function escHtml(s){
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function openDraftsModal(){
  renderDrafts();
  if (draftsModal && !draftsModal.open) draftsModal.showModal();
}

function closeDraftsModal(){
  if (draftsModal && draftsModal.open) draftsModal.close();
}

if (draftsBtn) draftsBtn.addEventListener('click', openDraftsModal);
if (draftsModalClose) draftsModalClose.addEventListener('click', closeDraftsModal);
if (draftsModal) {
  draftsModal.addEventListener('click', function(e){
    if (e.target === draftsModal) closeDraftsModal();
  });
}
if (deleteAllDraftsBtn) {
  deleteAllDraftsBtn.addEventListener('click', function(){
    if (confirm('Delete ALL saved surveys on this device? This cannot be undone.')) {
      try { localStorage.removeItem(LS_DRAFTS_KEY); } catch (e) { saveDrafts([]); }
      updateDraftsBadge();
      renderDrafts();
      showToast('All saved surveys deleted.');
    }
  });
}

// Batch CSV Export ("Export All (CSV)")
function getSpeciesCatalogInfo(){
  const info = {};
  const tables = [['Herbs & Dwarf Shrubs', 'table-herbs'], ['Shrubs', 'table-shrubs'], ['Trees', 'table-trees']];
  tables.forEach(([cat, tableId]) => {
    document.querySelectorAll('#' + tableId + ' tbody tr').forEach(row => {
      const cb = row.querySelector('input[type="checkbox"]');
      if (!cb) return;
      const lbl = row.querySelector('.col-common label');
      const sciSpan = row.querySelector('.col-scientific .sci-name');
      info[cb.id] = {
        cat,
        common: lbl ? lbl.textContent.trim() : '',
        sci: sciSpan ? sciSpan.textContent.trim() : ''
      };
    });
  });
  return info;
}

if (exportAllCsvBtn) {
  exportAllCsvBtn.addEventListener('click', function(){
    const drafts = getDrafts();
    if (drafts.length === 0) return;
    const catalog = getSpeciesCatalogInfo();
    const covLabels = {
      '1': '1 – Present/trace (<1%)',
      '2': '2 – Common (1–5%)',
      '3': '3 – Well represented (5–25%)',
      '4': '4 – Abundant (>25%)'
    };
    const regionLabels = {
      northern: 'Northern Wisconsin',
      'central-southern': 'Central & Southern Wisconsin',
      both: 'Both'
    };

    let csv = 'Stand ID,Date,County,Region,Region Number,Cover Type,Habitat Type,Collected By,GPS Location,Site Notes,Category,Common Name,Scientific Name,Coverage Class\n';
    drafts.forEach(d => {
      const m = (d.state && d.state.meta) || {};
      const stand = m['stand-id'] || '';
      const date = m['survey-date'] || '';
      const county = m['county'] || '';
      const reg = regionLabels[m['region']] || m['region'] || '';
      const regNum = m['region-number'] ? ('Region ' + m['region-number']) : '';
      const cover = m['cover-type'] || '';
      const hab = m['habitat-type'] || '';
      const by = m['collected-by'] || '';
      const loc = m['location'] || '';
      const notes = m['site-notes'] || '';

      const spMap = Object.assign({}, (d.state && d.state.species) || {});
      if (spMap['sp-ribes-spp-shrub']) {
        const leg = spMap['sp-ribes-spp-shrub'];
        const cur = spMap['sp-ribes-spp'] || { checked: false, coverage: '' };
        spMap['sp-ribes-spp'] = { checked: !!(cur.checked || leg.checked), coverage: cur.coverage || leg.coverage || '' };
        delete spMap['sp-ribes-spp-shrub'];
      }
      const customMap = (d.state && d.state.custom) || {};

      let rowCount = 0;
      Object.entries(spMap).forEach(([cbId, data]) => {
        if (!data || !data.checked) return;
        let cat = '';
        let common = '';
        let sci = '';
        if (catalog[cbId]) {
          cat = catalog[cbId].cat;
          common = catalog[cbId].common;
          sci = catalog[cbId].sci;
        }
        if (cbId.includes('-custom-')) {
          const suffix = cbId.replace(/^sp-/, '');
          cat = cbId.startsWith('sp-herbs-') ? 'Herbs & Dwarf Shrubs' : cbId.startsWith('sp-shrubs-') ? 'Shrubs' : 'Trees';
          common = (customMap['cn-' + suffix] || '').trim() || common;
          sci = (customMap['sn-' + suffix] || '').trim() || sci;
        }
        const cov = covLabels[data.coverage] || data.coverage || '';
        csv += [stand, date, county, reg, regNum, cover, hab, by, loc, notes, cat, common, sci, cov].map(csvCell).join(',') + '\n';
        rowCount++;
      });

      if (rowCount === 0) {
        csv += [stand, date, county, reg, regNum, cover, hab, by, loc, notes, '', '', '', ''].map(csvCell).join(',') + '\n';
      }
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'all-saved-surveys-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported ' + drafts.length + ' saved surveys to CSV.');
  });
}

// JSON Backup & Restore
if (backupJsonBtn) {
  backupJsonBtn.addEventListener('click', function(){
    const drafts = getDrafts();
    const payload = { version: 1, exportedAt: new Date().toISOString(), drafts };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'species-checklist-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Backed up ' + drafts.length + ' saved survey(s).');
  });
}

function isPlainObj(v){
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function validateDraftItem(d){
  if (!isPlainObj(d)) return false;
  if (!isPlainObj(d.state)) return false;
  if (!isPlainObj(d.state.meta) || !isPlainObj(d.state.species)) return false;
  if (d.state.custom !== undefined && !isPlainObj(d.state.custom)) return false;
  if (d.state.dynamicCustom !== undefined && !Array.isArray(d.state.dynamicCustom)) return false;
  return true;
}

if (restoreJsonBtn && restoreJsonInput) {
  restoreJsonBtn.addEventListener('click', () => restoreJsonInput.click());
  restoreJsonInput.addEventListener('change', function(){
    const file = this.files && this.files[0];
    this.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const list = Array.isArray(parsed) ? parsed : (isPlainObj(parsed) && Array.isArray(parsed.drafts) ? parsed.drafts : null);
        if (!list || !list.every(validateDraftItem)) {
          alert('Invalid backup file: expected a JSON survey backup matching the checklist schema.');
          return;
        }
        const existing = getDrafts();
        const sig = d => String(d.savedAt || '') + '|' + String(d.label || '');
        const seen = new Set(existing.map(sig));
        let added = 0;
        list.forEach(item => {
          const clean = {
            savedAt: typeof item.savedAt === 'number' ? item.savedAt : Date.now(),
            label: typeof item.label === 'string' ? item.label : 'Restored Survey',
            state: item.state
          };
          if (!seen.has(sig(clean))) {
            seen.add(sig(clean));
            existing.push(clean);
            added++;
          }
        });
        saveDrafts(existing);
        updateDraftsBadge();
        renderDrafts();
        showToast('Restored ' + added + ' survey(s) (' + existing.length + ' total).');
      } catch (err) {
        alert('Could not parse JSON backup file.');
      }
    };
    reader.readAsText(file);
  });
}

updateDraftsBadge();

// Accordion toolbar
(function(){
  const expand = document.getElementById('acc-expand-all');
  const collapse = document.getElementById('acc-collapse-all');
  const accordions = Array.from(document.querySelectorAll('details.section-accordion'));
  function syncAccordionToolbar(){
    const allOpen = accordions.length > 0 && accordions.every(d => d.open);
    const allClosed = accordions.length > 0 && accordions.every(d => !d.open);
    if (expand) {
      expand.disabled = allOpen;
      expand.classList.toggle('active', allClosed);
      expand.setAttribute('aria-disabled', String(allOpen));
    }
    if (collapse) {
      collapse.disabled = allClosed;
      collapse.classList.toggle('active', allOpen);
      collapse.setAttribute('aria-disabled', String(allClosed));
    }
  }
  if (expand) {
    expand.addEventListener('click', () => {
      accordions.forEach(d => d.open = true);
      syncAccordionToolbar();
    });
  }
  if (collapse) {
    collapse.addEventListener('click', () => {
      accordions.forEach(d => d.open = false);
      syncAccordionToolbar();
    });
  }
  accordions.forEach(det => {
    const key = 'acc_' + det.querySelector('summary').className;
    const saved = sessionStorage.getItem(key);
    if (saved === 'closed') det.open = false;
    det.addEventListener('toggle', () => {
      sessionStorage.setItem(key, det.open ? 'open' : 'closed');
      syncAccordionToolbar();
    });
  });
  syncAccordionToolbar();
})();

// Toast notification
function showToast(msg, duration){
  duration = duration || 2800;
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(function(){ t.classList.remove('show'); }, duration);
}

// Service Worker registration
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js')
      .then(reg => console.log('SW registered:', reg.scope))
      .catch(err => console.log('SW failed:', err));
  });
}

// PWA install prompt
(function(){
  let deferredPrompt;
  const installBtn = document.getElementById('btn-install');
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.classList.remove('is-hidden');
  });
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') installBtn.classList.add('is-hidden');
      deferredPrompt = null;
    });
  }
  window.addEventListener('appinstalled', () => {
    if (installBtn) installBtn.classList.add('is-hidden');
  });
})();

// Offline Wisconsin 72-County → Kotar Region Detection (Point-in-Polygon)
const WI_COUNTY_KOTAR = {
  // Region 1 (north)
  'Barron': { province: 'north', formRegion: 'northern', regionNumber: '1', htKey: '1' },
  'Burnett': { province: 'north', formRegion: 'northern', regionNumber: '1', htKey: '1' },
  'Polk': { province: 'north', formRegion: 'northern', regionNumber: '1', htKey: '1', alt: 'southern fringe also keys in Region 6' },
  'Washburn': { province: 'north', formRegion: 'northern', regionNumber: '1', htKey: '1' },
  // Region 2 (north)
  'Ashland': { province: 'north', formRegion: 'northern', regionNumber: '2', htKey: '2' },
  'Bayfield': { province: 'north', formRegion: 'northern', regionNumber: '2', htKey: '2' },
  'Douglas': { province: 'north', formRegion: 'northern', regionNumber: '2', htKey: '2' },
  'Iron': { province: 'north', formRegion: 'northern', regionNumber: '2', htKey: '2' },
  'Price': { province: 'north', formRegion: 'northern', regionNumber: '2', htKey: '2' },
  'Sawyer': { province: 'north', formRegion: 'northern', regionNumber: '2', htKey: '2', alt: 'eastern Sawyer Co. also keys in Region 3' },
  // Region 3 (north)
  'Florence': { province: 'north', formRegion: 'northern', regionNumber: '3', htKey: '3' },
  'Forest': { province: 'north', formRegion: 'northern', regionNumber: '3', htKey: '3' },
  'Langlade': { province: 'north', formRegion: 'northern', regionNumber: '3', htKey: '3', alt: 'southern edge also keys in Region 5' },
  'Lincoln': { province: 'north', formRegion: 'northern', regionNumber: '3', htKey: '3', alt: 'southern edge also keys in Region 5' },
  'Oneida': { province: 'north', formRegion: 'northern', regionNumber: '3', htKey: '3' },
  'Rusk': { province: 'north', formRegion: 'northern', regionNumber: '3', htKey: '3', alt: 'western edge also keys in Region 1' },
  'Taylor': { province: 'north', formRegion: 'northern', regionNumber: '3', htKey: '3' },
  'Vilas': { province: 'north', formRegion: 'northern', regionNumber: '3', htKey: '3' },
  // Region 4 (north)
  'Door': { province: 'north', formRegion: 'northern', regionNumber: '4', htKey: 'door', subLabel: 'Door Peninsula' },
  'Marinette': { province: 'north', formRegion: 'northern', regionNumber: '4', htKey: '4' },
  'Menominee': { province: 'north', formRegion: 'northern', regionNumber: '4', htKey: '4' },
  'Oconto': { province: 'north', formRegion: 'northern', regionNumber: '4', htKey: '4' },
  'Shawano': { province: 'north', formRegion: 'northern', regionNumber: '4', htKey: '4', alt: 'western edge also keys in Region 5' },
  // Region 5 (north)
  'Clark': { province: 'north', formRegion: 'northern', regionNumber: '5', htKey: '5', alt: 'N Clark Co. also keys in Region 3; SW also keys in Region 6' },
  'Marathon': { province: 'north', formRegion: 'northern', regionNumber: '5', htKey: '5', alt: 'N/E Marathon Co. also keys in Region 3' },
  'Portage': { province: 'north', formRegion: 'northern', regionNumber: '5', htKey: '5', alt: 'southern sand plain also keys in Region 9' },
  'Waupaca': { province: 'north', formRegion: 'northern', regionNumber: '5', htKey: '5', alt: 'east Waupaca Co. also keys in Region 4; SW also keys in Region 9' },
  'Wood': { province: 'north', formRegion: 'northern', regionNumber: '5', htKey: '5', alt: 'southern sand plain also keys in Region 9' },
  // Region 6 (south)
  'Buffalo': { province: 'south', formRegion: 'central-southern', regionNumber: '6', htKey: '6', alt: 'southern bluffs also key in Region 7' },
  'Chippewa': { province: 'south', formRegion: 'central-southern', regionNumber: '6', htKey: '6', alt: 'NE moraine also keys in Region 3' },
  'Dunn': { province: 'south', formRegion: 'central-southern', regionNumber: '6', htKey: '6' },
  'Eau Claire': { province: 'south', formRegion: 'central-southern', regionNumber: '6', htKey: '6' },
  'Jackson': { province: 'south', formRegion: 'central-southern', regionNumber: '6', htKey: '6', alt: 'eastern sand plain also keys in Region 9' },
  'Pepin': { province: 'south', formRegion: 'central-southern', regionNumber: '6', htKey: '6' },
  'Pierce': { province: 'south', formRegion: 'central-southern', regionNumber: '6', htKey: '6' },
  'St. Croix': { province: 'south', formRegion: 'central-southern', regionNumber: '6', htKey: '6' },
  'Trempealeau': { province: 'south', formRegion: 'central-southern', regionNumber: '6', htKey: '6' },
  // Region 7 (south)
  'Crawford': { province: 'south', formRegion: 'central-southern', regionNumber: '7', htKey: '7' },
  'La Crosse': { province: 'south', formRegion: 'central-southern', regionNumber: '7', htKey: '7' },
  'Monroe': { province: 'south', formRegion: 'central-southern', regionNumber: '7', htKey: '7', alt: 'northern sands also key in Region 6' },
  'Richland': { province: 'south', formRegion: 'central-southern', regionNumber: '7', htKey: '7' },
  'Sauk': { province: 'south', formRegion: 'central-southern', regionNumber: '7', htKey: '7', alt: 'along WI River sands also keys in Region 9' },
  'Vernon': { province: 'south', formRegion: 'central-southern', regionNumber: '7', htKey: '7' },
  // Region 8 (south)
  'Grant': { province: 'south', formRegion: 'central-southern', regionNumber: '8', htKey: '8' },
  'Iowa': { province: 'south', formRegion: 'central-southern', regionNumber: '8', htKey: '8' },
  'Lafayette': { province: 'south', formRegion: 'central-southern', regionNumber: '8', htKey: '8' },
  // Region 9 (south)
  'Adams': { province: 'south', formRegion: 'central-southern', regionNumber: '9', htKey: '9' },
  'Juneau': { province: 'south', formRegion: 'central-southern', regionNumber: '9', htKey: '9', alt: 'SW hills also key in Region 7' },
  'Marquette': { province: 'south', formRegion: 'central-southern', regionNumber: '9', htKey: '9' },
  'Waushara': { province: 'south', formRegion: 'central-southern', regionNumber: '9', htKey: '9' },
  // Region 10 (south)
  'Columbia': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10', alt: 'NW Columbia Co. also keys in Region 9' },
  'Dane': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10', alt: 'western Driftless townships also key in Region 8' },
  'Dodge': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10' },
  'Fond du Lac': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10', alt: 'eastern Kettle Moraine also keys in Region 11' },
  'Green': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10', alt: 'western townships also key in Region 8' },
  'Green Lake': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10', alt: 'western sands also key in Region 9' },
  'Jefferson': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10' },
  'Kenosha': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10' },
  'Racine': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10' },
  'Rock': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10' },
  'Walworth': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10' },
  'Washington': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10', alt: 'near eastern border also keys in Region 11' },
  'Waukesha': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10' },
  'Winnebago': { province: 'south', formRegion: 'central-southern', regionNumber: '10', htKey: '10' },
  // Region 11 (south)
  'Brown': { province: 'south', formRegion: 'central-southern', regionNumber: '11', htKey: '11', alt: 'northern fringe also keys in Region 4' },
  'Calumet': { province: 'south', formRegion: 'central-southern', regionNumber: '11', htKey: '11' },
  'Kewaunee': { province: 'south', formRegion: 'central-southern', regionNumber: '11', htKey: '11' },
  'Manitowoc': { province: 'south', formRegion: 'central-southern', regionNumber: '11', htKey: '11' },
  'Milwaukee': { province: 'south', formRegion: 'central-southern', regionNumber: '11', htKey: '11' },
  'Outagamie': { province: 'south', formRegion: 'central-southern', regionNumber: '11', htKey: '11', alt: 'northern half also keys in Region 4' },
  'Ozaukee': { province: 'south', formRegion: 'central-southern', regionNumber: '11', htKey: '11' },
  'Sheboygan': { province: 'south', formRegion: 'central-southern', regionNumber: '11', htKey: '11' }
};

const BARABOO_HILLS_RING = [
  [43.37, -90.03],
  [43.50, -90.03],
  [43.51, -89.56],
  [43.38, -89.56]
];

function pointInLatLonRing(lat, lon, ring){
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][1], yi = ring[i][0];
    const xj = ring[j][1], yj = ring[j][0];
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeoRing(lat, lon, ring){
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeoPolyRings(lat, lon, rings){
  if (!rings || !rings.length || !pointInGeoRing(lat, lon, rings[0])) return false;
  for (let k = 1; k < rings.length; k++) {
    if (pointInGeoRing(lat, lon, rings[k])) return false;
  }
  return true;
}

function pointInPolygon(lat, lon, geometry){
  if (!geometry) return false;
  if (geometry.type === 'Polygon') return pointInGeoPolyRings(lat, lon, geometry.coordinates);
  if (geometry.type === 'MultiPolygon') return geometry.coordinates.some(poly => pointInGeoPolyRings(lat, lon, poly));
  return false;
}

function haversineKm(lat1, lon1, lat2, lon2){
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function minDistanceKmToGeometry(lat, lon, geometry){
  let minKm = Infinity;
  const scanRing = ring => {
    for (let i = 0; i < ring.length; i++) {
      const d = haversineKm(lat, lon, ring[i][1], ring[i][0]);
      if (d < minKm) minKm = d;
    }
  };
  if (geometry.type === 'Polygon') geometry.coordinates.forEach(scanRing);
  else if (geometry.type === 'MultiPolygon') geometry.coordinates.forEach(poly => poly.forEach(scanRing));
  return minKm;
}

function findWisconsinCounty(lat, lon){
  const counties = window.WI_COUNTIES_GEOJSON;
  if (!Array.isArray(counties)) return null;
  for (const c of counties) {
    if (pointInPolygon(lat, lon, c)) return c.name;
  }
  let bestName = null;
  let bestDist = Infinity;
  for (const c of counties) {
    const d = minDistanceKmToGeometry(lat, lon, c);
    if (d < bestDist) {
      bestDist = d;
      bestName = c.name;
    }
  }
  return bestDist <= 3.0 ? bestName : null;
}

function resolveCountyKotar(countyName, lat, lon){
  const base = WI_COUNTY_KOTAR[countyName];
  if (!base) return null;
  const info = Object.assign({}, base);

  if (countyName === 'Door' || (countyName === 'Kewaunee' && typeof lat === 'number' && lat > 44.58)) {
    info.htKey = 'door';
    info.province = 'north';
    info.formRegion = 'northern';
    info.regionNumber = '4';
    info.subLabel = 'Door Peninsula';
    return info;
  }

  if ((countyName === 'Sauk' || countyName === 'Columbia') && typeof lat === 'number' && typeof lon === 'number' && pointInLatLonRing(lat, lon, BARABOO_HILLS_RING)) {
    info.htKey = 'B';
    info.province = 'south';
    info.formRegion = 'central-southern';
    info.regionNumber = '7';
    info.subLabel = 'Baraboo Hills';
    return info;
  }

  return info;
}

function applyCountyKotarSync(countyName, lat, lon, source){
  const countyEl = document.getElementById('county');
  const noteEl = document.getElementById('county-note');
  if (source === 'gps' && countyEl && countyName) {
    countyEl.value = countyName;
  }
  if (!countyName) {
    if (noteEl) noteEl.textContent = '';
    return null;
  }
  const info = resolveCountyKotar(countyName, lat, lon);
  if (!info) return null;

  const regEl = document.getElementById('region');
  const regNumEl = document.getElementById('region-number');
  if (regEl) regEl.value = info.formRegion;
  if (regNumEl) regNumEl.value = info.regionNumber;

  if (typeof window.syncHTRegionFromForm === 'function') {
    window.syncHTRegionFromForm(info.htKey);
  }
  saveState();

  const regionPart = info.subLabel
    ? (info.htKey === 'B' ? 'Region 7 / Baraboo Hills' : 'Kotar Region ' + info.regionNumber + ' / ' + info.subLabel)
    : 'Kotar Region ' + info.regionNumber;
  const coLabel = info.subLabel ? (countyName + ' Co. (' + info.subLabel + ')') : (countyName + ' Co.');
  const msg = 'Detected: ' + coLabel + ' → ' + regionPart + (info.alt ? ' (Note: ' + info.alt + ')' : '');
  if (noteEl) noteEl.textContent = msg;
  return { info, summary: msg };
}

const countySelectEl = document.getElementById('county');
if (countySelectEl) {
  countySelectEl.addEventListener('change', function(){
    applyCountyKotarSync(this.value, null, null, 'manual');
  });
}

// GPS: multi-sample averaging for field accuracy
(function(){
  const gpsBtn = document.getElementById('btn-gps');
  const locationField = document.getElementById('location');
  const gpsStatus = document.getElementById('gps-status');
  let watchId = null;
  let giveUpTimer = null;
  let samples = [];
  let readingCount = 0;

  const WARMUP_SKIP = 3;
  const TARGET_SAMPLES = 5;
  const MAX_ACC_M = 30;
  const TOTAL_TIMEOUT = 45000;

  function stopWatch(){
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    if (giveUpTimer !== null) {
      clearTimeout(giveUpTimer);
      giveUpTimer = null;
    }
  }

  function average(arr){
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  }

  function progressBar(n, total){
    const filled = Math.round((n / total) * 8);
    return '[' + '█'.repeat(filled) + '░'.repeat(8 - filled) + '] ' + n + '/' + total;
  }

  function showResult(lat, lon, acc, alt, sampleCount){
    stopWatch();
    const coordsText = lat.toFixed(6) + ', ' + lon.toFixed(6);
    const accClass = acc <= 10 ? 'acc-good' : acc <= 25 ? 'acc-warn' : 'acc-bad';
    locationField.value = coordsText;

    const detectedCounty = findWisconsinCounty(lat, lon);
    const countyRes = detectedCounty ? applyCountyKotarSync(detectedCounty, lat, lon, 'gps') : null;
    saveState();

    gpsStatus.textContent = '';

    gpsStatus.appendChild(document.createTextNode('✅ '));
    const coordsStrong = document.createElement('strong');
    coordsStrong.textContent = coordsText;
    gpsStatus.appendChild(coordsStrong);

    gpsStatus.appendChild(document.createTextNode(' \u00a0·\u00a0 Accuracy: '));
    const accStrong = document.createElement('strong');
    accStrong.className = accClass;
    accStrong.textContent = '±' + Math.round(acc) + ' m';
    gpsStatus.appendChild(accStrong);

    if (alt !== null && !isNaN(alt)) {
      gpsStatus.appendChild(document.createTextNode(' \u00a0·\u00a0 Alt: '));
      const altStrong = document.createElement('strong');
      altStrong.textContent = Math.round(alt) + ' m';
      gpsStatus.appendChild(altStrong);
    }

    gpsStatus.appendChild(document.createTextNode(' \u00a0·\u00a0 '));
    const sampleSpan = document.createElement('span');
    sampleSpan.className = 'gps-meta';
    sampleSpan.textContent = sampleCount + ' samples averaged';
    gpsStatus.appendChild(sampleSpan);

    gpsStatus.appendChild(document.createTextNode(' \u00a0'));
    const retryBtn = document.createElement('button');
    retryBtn.id = 'gps-retry';
    retryBtn.type = 'button';
    retryBtn.className = 'gps-retry-btn';
    retryBtn.textContent = '🔄 Retry';
    retryBtn.addEventListener('click', startGPS);
    gpsStatus.appendChild(retryBtn);

    if (countyRes && countyRes.summary) {
      gpsStatus.appendChild(document.createElement('br'));
      const coSpan = document.createElement('span');
      coSpan.className = 'county-note';
      coSpan.textContent = countyRes.summary;
      gpsStatus.appendChild(coSpan);
    }

    gpsBtn.disabled = false;
    gpsBtn.textContent = '📍 Get Location';
  }

  function finalize(){
    stopWatch();
    if (samples.length === 0) {
      gpsStatus.textContent = '⚠️ No accurate GPS fix obtained. Move to an open area and retry.';
      gpsBtn.disabled = false;
      gpsBtn.textContent = '📍 Get Location';
      return;
    }
    samples.sort((a, b) => a.accuracy - b.accuracy);
    const best = samples.slice(0, TARGET_SAMPLES);
    const lat = average(best.map(s => s.lat));
    const lon = average(best.map(s => s.lon));
    const acc = average(best.map(s => s.accuracy));
    const alt = best[0].altitude;
    showResult(lat, lon, acc, alt, best.length);
  }

  function startGPS(){
    if (!navigator.geolocation) {
      gpsStatus.textContent = 'Geolocation is not supported by your browser.';
      return;
    }
    stopWatch();
    samples = [];
    readingCount = 0;
    gpsBtn.disabled = true;
    gpsBtn.textContent = '⏳ Locating…';
    gpsStatus.textContent = '';
    gpsStatus.appendChild(document.createTextNode('📡 Warming up GPS… hold device still with clear sky view.'));
    gpsStatus.appendChild(document.createElement('br'));
    const iosSpan = document.createElement('span');
    iosSpan.className = 'gps-meta';
    iosSpan.appendChild(document.createTextNode('iOS users: Settings → Privacy → Location → Safari/Chrome → '));
    const iosStrong = document.createElement('strong');
    iosStrong.textContent = 'Precise Location ON';
    iosSpan.appendChild(iosStrong);
    gpsStatus.appendChild(iosSpan);

    giveUpTimer = setTimeout(() => {
      if (samples.length > 0) {
        gpsStatus.textContent = '⚠️ Timeout reached — using best samples collected.';
        finalize();
      } else {
        stopWatch();
        gpsStatus.textContent = '⚠️ GPS unavailable. Check location permissions and try outdoors.';
        gpsBtn.disabled = false;
        gpsBtn.textContent = '📍 Get Location';
      }
    }, TOTAL_TIMEOUT);

    watchId = navigator.geolocation.watchPosition(
      function(pos){
        readingCount++;
        const acc = pos.coords.accuracy;
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;

        if (readingCount <= WARMUP_SKIP) {
          gpsStatus.textContent =
            '📡 Warming up… discarding coarse reading ' + readingCount +
            '/' + WARMUP_SKIP + ' (±' + Math.round(acc) + ' m)';
          return;
        }

        if (acc <= MAX_ACC_M) {
          samples.push({ lat, lon, accuracy: acc, altitude: pos.coords.altitude });
          gpsStatus.textContent = '';
          gpsStatus.appendChild(document.createTextNode('📡 Collecting samples… ' + progressBar(samples.length, TARGET_SAMPLES) + '   '));
          const accSpan = document.createElement('span');
          accSpan.className = 'gps-meta';
          accSpan.textContent = '±' + Math.round(acc) + ' m';
          gpsStatus.appendChild(accSpan);
        } else {
          gpsStatus.textContent =
            '📡 Waiting for better signal… current: ±' + Math.round(acc) +
            ' m (need ≤' + MAX_ACC_M + ' m)';
        }

        if (samples.length >= TARGET_SAMPLES) {
          finalize();
        }
      },
      function(err){
        stopWatch();
        let msg = '⚠️ Could not get location.';
        if (err.code === 1) msg = '⚠️ Permission denied. Go to browser Settings → Location → Allow.';
        else if (err.code === 2) msg = '⚠️ GPS signal unavailable. Move outdoors and retry.';
        else if (err.code === 3) msg = '⚠️ GPS timed out. Move to an open area and retry.';
        gpsStatus.textContent = msg;
        gpsBtn.disabled = false;
        gpsBtn.textContent = '📍 Get Location';
      },
      { enableHighAccuracy: true, timeout: 45000, maximumAge: 0 }
    );
  }

  if (gpsBtn) gpsBtn.addEventListener('click', startGPS);
})();

// Habitat Type Identifier (Kotar et al. 2002 & Kotar & Burger 1996)
(function(){
const REGION_INFO = {
  1: "NW Wisconsin: Burnett, Washburn, Polk, Barron Counties. Sandy outwash plains & moraines. Pines, oaks, aspen dominant.",
  2: "N Wisconsin Lake Superior border: Douglas, Bayfield, Ashland, Sawyer, Price, Iron Counties. Superior Clay Plain, Penokee-Gogebic Range.",
  3: "Central/NE Wisconsin: Vilas, Oneida, Lincoln, Taylor, Langlade, Forest, Florence, Marathon, Clark, Rusk. Diverse landforms.",
  4: "NE Wisconsin & Lake Michigan border: Marinette, Oconto, Menominee, Shawano, Outagamie + Door Peninsula. Beech-maple forests.",
  5: "Southern fringe of N WI: Clark, Marathon, Wood, Portage, Waupaca, Lincoln (S). Transition zone; some southern species present.",
  door: "Door Peninsula (special subregion within Region 4): Hemlock-Beech types unique to this area."
};

// ─────────────────────────────────────────────────────────────────────────────
// HABITAT TYPE DATABASE
// regions: array of region numbers where this type occurs (from index table p.2-14)
// "door" = Door Peninsula subregion
// ─────────────────────────────────────────────────────────────────────────────
const HABITAT_TYPES = [
  // ── GROUP 1: Very Dry to Dry, Poor ──────────────────────────────────────────
  {
    code:"PQE", group:1, regions:[3],
    fullName:"Pinus strobus - Quercus rubra / Epigaea repens",
    commonName:"White Pine - Red Oak / Trailing Arbutus",
    groupDesc:"Very Dry to Dry, Poor",
    diagnosticSpecies:["Epigaea repens","Gaultheria procumbens","Vaccinium angustifolium",
      "Vaccinium myrtilloides","Cladina rangiferina mitis","Lycopodium clavatum",
      "Lycopodium complanatum","Arctostaphylos uva-ursi","Comptonia peregrina"]
  },
  {
    code:"PQG", group:1, regions:[2],
    fullName:"Pinus strobus - Quercus spp. / Gaultheria procumbens",
    commonName:"White Pine - Oak / Wintergreen",
    groupDesc:"Very Dry to Dry, Poor",
    diagnosticSpecies:["Gaultheria procumbens","Vaccinium angustifolium","Vaccinium myrtilloides",
      "Epigaea repens","Arctostaphylos uva-ursi","Comptonia peregrina",
      "Lycopodium clavatum","Lycopodium complanatum","Cladina rangiferina mitis",
      "Rosa spp.","Galium boreale"]
  },
  {
    code:"PQGCe", group:1, regions:[1],
    fullName:"Pinus strobus - Quercus spp. / Gaultheria procumbens - Ceanothus americanus",
    commonName:"White Pine - Oak / Wintergreen - New Jersey Tea",
    groupDesc:"Very Dry to Dry, Poor",
    diagnosticSpecies:["Gaultheria procumbens","Ceanothus americanus","Galium boreale",
      "Anemone quinquefolia","Lysimachia quadrifolia","Diervilla lonicera",
      "Achillea millefolium","Vaccinium angustifolium"]
  },
  {
    code:"PArV", group:1, regions:[3],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium",
    commonName:"White Pine - Red Maple / Blueberry",
    groupDesc:"Very Dry to Dry, Poor",
    diagnosticSpecies:["Vaccinium angustifolium","Vaccinium myrtilloides","Gaultheria procumbens",
      "Comptonia peregrina","Lycopodium obscurum","Diervilla lonicera",
      "Epigaea repens","Melampyrum lineare"]
  },
  {
    code:"PArV-U", group:1, regions:[2,3],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium, Uvularia sessilifolia variant",
    commonName:"White Pine - Red Maple / Blueberry - Sessile Bellwort variant",
    groupDesc:"Very Dry to Dry, Poor",
    diagnosticSpecies:["Vaccinium angustifolium","Vaccinium myrtilloides","Gaultheria procumbens",
      "Uvularia sessilifolia","Aralia nudicaulis","Aster macrophyllus","Comptonia peregrina"]
  },
  {
    code:"PArVAo", group:1, regions:[4],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium - Apocynum androsaemifolium",
    commonName:"White Pine - Red Maple / Blueberry - Spreading Dogbane",
    groupDesc:"Very Dry to Dry, Poor",
    diagnosticSpecies:["Apocynum androsaemifolium","Vaccinium angustifolium","Gaultheria procumbens",
      "Diervilla lonicera","Comptonia peregrina","Lysimachia quadrifolia"]
  },
  {
    code:"QAp", group:1, regions:[1],
    fullName:"Quercus spp. / Amorpha canescens",
    commonName:"Oak / Lead Plant",
    groupDesc:"Very Dry to Dry, Poor",
    diagnosticSpecies:["Amorpha canescens","Campanula rotundifolia","Smilacina stellata",
      "Rhus radicans","Cornus racemosa","Galium boreale","Ribes spp.","Achillea millefolium"]
  },
  // ── GROUP 2: Dry to Dry-Mesic, Poor to Medium ───────────────────────────────
  {
    code:"PArVAm", group:2, regions:[1],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium - Amphicarpa bracteata",
    commonName:"White Pine - Red Maple / Blueberry - Hog Peanut",
    groupDesc:"Dry to Dry-Mesic, Poor to Medium",
    diagnosticSpecies:["Amphicarpa bracteata","Vaccinium angustifolium","Aster macrophyllus",
      "Aralia nudicaulis","Geranium maculatum","Diervilla lonicera",
      "Galium boreale","Lysimachia quadrifolia","Thalictrum dioicum",
      "Viburnum rafinesquianum","Desmodium glutinosum"]
  },
  {
    code:"PArVHa", group:2, regions:[5],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium - Hamamelis virginiana",
    commonName:"White Pine - Red Maple / Blueberry - Witch Hazel",
    groupDesc:"Dry to Dry-Mesic, Poor to Medium",
    diagnosticSpecies:["Hamamelis virginiana","Vaccinium angustifolium","Aralia nudicaulis",
      "Aster macrophyllus","Diervilla lonicera","Gaultheria procumbens",
      "Lycopodium complanatum","Pteridium aquilinum"]
  },
  {
    code:"PArVAa", group:2, regions:[3],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium - Aralia nudicaulis",
    commonName:"White Pine - Red Maple / Blueberry - Wild Sarsaparilla",
    groupDesc:"Dry to Dry-Mesic, Poor to Medium",
    diagnosticSpecies:["Aralia nudicaulis","Vaccinium angustifolium","Gaultheria procumbens",
      "Aster macrophyllus","Pteridium aquilinum","Lycopodium obscurum",
      "Maianthemum canadense","Diervilla lonicera","Linnaea borealis"]
  },
  {
    code:"PArVAa-Vb", group:2, regions:[4],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium - Aralia nudicaulis, Viburnum acerifolium variant",
    commonName:"White Pine - Red Maple / Blueberry - Wild Sarsaparilla, Viburnum variant",
    groupDesc:"Dry to Dry-Mesic, Poor to Medium",
    diagnosticSpecies:["Aralia nudicaulis","Vaccinium angustifolium","Viburnum acerifolium",
      "Aster macrophyllus","Pteridium aquilinum","Maianthemum canadense"]
  },
  {
    code:"PArVAa-Po", group:2, regions:[2],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium - Aralia nudicaulis, Polygonatum pubescens variant",
    commonName:"White Pine - Red Maple / Blueberry - Wild Sarsaparilla, Solomon's Seal variant",
    groupDesc:"Dry to Dry-Mesic, Poor to Medium",
    diagnosticSpecies:["Aralia nudicaulis","Vaccinium angustifolium","Polygonatum pubescens",
      "Gaultheria procumbens","Lycopodium obscurum","Mitchella repens","Streptopus roseus"]
  },
  {
    code:"PArVPo", group:2, regions:[4],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium - Polygonatum pubescens",
    commonName:"White Pine - Red Maple / Blueberry - Hairy Solomon's Seal",
    groupDesc:"Dry to Dry-Mesic, Poor to Medium",
    diagnosticSpecies:["Polygonatum pubescens","Vaccinium angustifolium","Aralia nudicaulis",
      "Aster macrophyllus","Gaultheria procumbens","Maianthemum canadense"]
  },
  // ── GROUP 3: Dry-Mesic, Poor to Rich ────────────────────────────────────────
  {
    code:"AVVb", group:3, regions:[3],
    fullName:"Acer saccharum / Vaccinium angustifolium - Viburnum acerifolium",
    commonName:"Sugar Maple / Blueberry - Maple-leaved Viburnum",
    groupDesc:"Dry-Mesic, Poor to Rich",
    diagnosticSpecies:["Vaccinium angustifolium","Viburnum acerifolium","Aster macrophyllus",
      "Pteridium aquilinum","Aralia nudicaulis","Diervilla lonicera",
      "Maianthemum canadense","Trillium spp."]
  },
  {
    code:"AVCl", group:3, regions:[2],
    fullName:"Acer saccharum / Vaccinium spp. - Clintonia borealis",
    commonName:"Sugar Maple / Blueberry - Yellow Clintonia",
    groupDesc:"Dry-Mesic, Poor to Rich",
    diagnosticSpecies:["Clintonia borealis","Vaccinium angustifolium","Vaccinium myrtilloides",
      "Pteridium aquilinum","Corylus cornuta","Acer spicatum",
      "Diervilla lonicera","Anemone quinquefolia","Cornus canadensis"]
  },
  {
    code:"TFAa", group:3, regions:["door"],
    fullName:"Tsuga canadensis - Fagus grandifolia / Aralia nudicaulis",
    commonName:"Eastern Hemlock - American Beech / Wild Sarsaparilla",
    groupDesc:"Dry-Mesic, Poor to Rich",
    diagnosticSpecies:["Aralia nudicaulis","Maianthemum canadense","Aster macrophyllus",
      "Trillium spp.","Pteridium aquilinum","Viburnum acerifolium"]
  },
  {
    code:"AVDe", group:3, regions:[1],
    fullName:"Acer saccharum / Vaccinium angustifolium - Desmodium glutinosum",
    commonName:"Sugar Maple / Blueberry - Pointed-leaved Tick Trefoil",
    groupDesc:"Dry-Mesic, Poor to Rich",
    diagnosticSpecies:["Desmodium glutinosum","Vaccinium angustifolium","Viburnum acerifolium",
      "Hepatica americana","Trillium spp.","Osmunda claytoniana",
      "Cornus alternifolia","Mitchella repens","Viola pubescens"]
  },
  {
    code:"AVb-V", group:3, regions:[5],
    fullName:"Acer saccharum / Viburnum acerifolium, Vaccinium angustifolium variant",
    commonName:"Sugar Maple / Maple-leaved Viburnum, Blueberry variant",
    groupDesc:"Dry-Mesic, Poor to Rich",
    diagnosticSpecies:["Viburnum acerifolium","Vaccinium angustifolium","Trillium spp.",
      "Aralia nudicaulis","Maianthemum canadense","Mitchella repens"]
  },
  {
    code:"ACl", group:3, regions:[2],
    fullName:"Acer saccharum / Clintonia borealis",
    commonName:"Sugar Maple / Yellow Clintonia",
    groupDesc:"Dry-Mesic, Poor to Rich",
    diagnosticSpecies:["Clintonia borealis","Corylus cornuta","Dryopteris spinulosa",
      "Acer spicatum","Cornus alternifolia","Galium triflorum",
      "Smilacina racemosa","Vaccinium angustifolium"]
  },
  {
    code:"AVb", group:3, regions:[3,4,5],
    fullName:"Acer saccharum / Viburnum acerifolium",
    commonName:"Sugar Maple / Maple-leaved Viburnum",
    groupDesc:"Dry-Mesic, Poor to Rich",
    diagnosticSpecies:["Viburnum acerifolium","Aster macrophyllus","Pteridium aquilinum",
      "Aralia nudicaulis","Trillium spp.","Smilacina racemosa",
      "Hamamelis virginiana","Maianthemum canadense","Hepatica americana"]
  },
  {
    code:"AAt", group:3, regions:[1],
    fullName:"Acer saccharum / Athyrium filix-femina",
    commonName:"Sugar Maple / Lady Fern",
    groupDesc:"Dry-Mesic, Poor to Rich",
    diagnosticSpecies:["Athyrium filix-femina","Aster macrophyllus","Osmorhiza claytoni",
      "Trillium spp.","Thalictrum dioicum","Amphicarpa bracteata",
      "Smilacina racemosa","Geranium maculatum","Desmodium glutinosum",
      "Uvularia sessilifolia","Osmunda claytoniana"]
  },
  {
    code:"ATFPo", group:3, regions:["door"],
    fullName:"Acer saccharum - Tsuga canadensis - Fagus grandifolia / Polygonatum pubescens",
    commonName:"Sugar Maple - Hemlock - Beech / Hairy Solomon's Seal",
    groupDesc:"Dry-Mesic, Poor to Rich",
    diagnosticSpecies:["Polygonatum pubescens","Aralia nudicaulis","Maianthemum canadense",
      "Aster macrophyllus","Trillium spp.","Smilacina racemosa","Viburnum acerifolium"]
  },
  // ── GROUP 4: Mesic, Medium to Very Rich ─────────────────────────────────────
  {
    code:"AFVb", group:4, regions:[4],
    fullName:"Acer saccharum - Fagus grandifolia / Viburnum acerifolium",
    commonName:"Sugar Maple - American Beech / Maple-leaved Viburnum",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Viburnum acerifolium","Aralia nudicaulis","Maianthemum canadense",
      "Trillium spp.","Aster macrophyllus","Smilacina racemosa",
      "Polygonatum pubescens","Dryopteris spinulosa"]
  },
  {
    code:"ATM", group:4, regions:[2,3,4,5],
    fullName:"Acer saccharum - Tsuga canadensis / Maianthemum canadense",
    commonName:"Sugar Maple - Eastern Hemlock / Wild Lily-of-the-Valley",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Maianthemum canadense","Dryopteris spinulosa","Trillium spp.",
      "Athyrium filix-femina","Cornus alternifolia","Galium triflorum",
      "Actaea rubra","Osmorhiza claytoni","Hepatica americana",
      "Smilacina racemosa","Viburnum acerifolium"]
  },
  {
    code:"ATFSt", group:4, regions:["door"],
    fullName:"Acer saccharum - Tsuga canadensis - Fagus grandifolia / Streptopus roseus",
    commonName:"Sugar Maple - Hemlock - Beech / Rosy Twisted-stalk",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Streptopus roseus","Maianthemum canadense","Dryopteris spinulosa",
      "Trillium spp.","Cornus alternifolia","Galium triflorum","Clintonia borealis"]
  },
  {
    code:"ATFD", group:4, regions:[4],
    fullName:"Acer saccharum - Tsuga canadensis - Fagus grandifolia / Dryopteris spinulosa",
    commonName:"Sugar Maple - Hemlock - Beech / Spinulose Shield Fern",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Dryopteris spinulosa","Maianthemum canadense","Trillium spp.",
      "Galium triflorum","Clintonia borealis","Streptopus roseus","Athyrium filix-femina"]
  },
  {
    code:"AAs", group:4, regions:[2],
    fullName:"Acer saccharum / Arisaema atrorubens",
    commonName:"Sugar Maple / Jack-in-the-Pulpit",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Arisaema atrorubens","Viola pubescens","Osmorhiza claytoni",
      "Athyrium filix-femina","Trillium spp.","Aralia racemosa",
      "Osmunda claytoniana","Ribes spp.","Dryopteris disjuncta",
      "Actaea rubra","Hepatica americana"]
  },
  {
    code:"ATD", group:4, regions:[3],
    fullName:"Acer saccharum - Tsuga canadensis / Dryopteris spinulosa",
    commonName:"Sugar Maple - Eastern Hemlock / Spinulose Shield Fern",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Dryopteris spinulosa","Maianthemum canadense","Trillium spp.",
      "Cornus alternifolia","Galium triflorum","Actaea rubra",
      "Osmorhiza claytoni","Clintonia borealis","Viburnum acerifolium"]
  },
  {
    code:"ATDH", group:4, regions:[4],
    fullName:"Acer saccharum - Tsuga canadensis / Dryopteris spinulosa - Hydrophyllum virginianum",
    commonName:"Sugar Maple - Eastern Hemlock / Spinulose Fern - Virginia Waterleaf",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Dryopteris spinulosa","Hydrophyllum virginianum","Maianthemum canadense",
      "Trillium spp.","Galium triflorum","Actaea rubra","Osmorhiza claytoni"]
  },
  {
    code:"AHVb", group:4, regions:[5],
    fullName:"Acer saccharum / Hydrophyllum virginianum - Viburnum acerifolium",
    commonName:"Sugar Maple / Virginia Waterleaf - Maple-leaved Viburnum",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Hydrophyllum virginianum","Viburnum acerifolium","Trillium spp.",
      "Actaea rubra","Osmorhiza claytoni","Aralia racemosa","Galium triflorum"]
  },
  {
    code:"AFAd", group:4, regions:[4],
    fullName:"Acer saccharum - Fagus grandifolia / Adiantum pedatum",
    commonName:"Sugar Maple - American Beech / Maidenhair Fern",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Adiantum pedatum","Trillium spp.","Osmorhiza claytoni",
      "Sanguinaria canadensis","Actaea rubra","Caulophyllum thalictroides",
      "Hydrophyllum virginianum"]
  },
  {
    code:"AFAl", group:4, regions:["door"],
    fullName:"Acer saccharum - Fagus grandifolia / Allium tricoccum",
    commonName:"Sugar Maple - American Beech / Wild Leek",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Allium tricoccum","Adiantum pedatum","Sanguinaria canadensis",
      "Actaea rubra","Trillium spp.","Osmorhiza claytoni","Caulophyllum thalictroides"]
  },
  {
    code:"ACaCi", group:4, regions:[1],
    fullName:"Acer saccharum / Caulophyllum thalictroides - Circaea spp.",
    commonName:"Sugar Maple / Blue Cohosh - Enchanter's Nightshade",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Caulophyllum thalictroides","Circaea quadrisulcata","Circaea alpina",
      "Sanguinaria canadensis","Hepatica acutiloba","Arisaema atrorubens",
      "Sambucus pubens","Hydrophyllum virginianum","Actaea rubra",
      "Osmorhiza claytoni","Trillium spp."]
  },
  {
    code:"AOCa", group:4, regions:[3],
    fullName:"Acer saccharum / Osmorhiza claytoni - Caulophyllum thalictroides",
    commonName:"Sugar Maple / Sweet Cicely - Blue Cohosh",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Osmorhiza claytoni","Caulophyllum thalictroides","Sanguinaria canadensis",
      "Actaea rubra","Trillium spp.","Hydrophyllum virginianum",
      "Galium triflorum","Aquilegia canadensis","Hepatica acutiloba"]
  },
  {
    code:"AH", group:4, regions:[3,4,5],
    fullName:"Acer saccharum / Hydrophyllum virginianum",
    commonName:"Sugar Maple / Virginia Waterleaf",
    groupDesc:"Mesic, Medium to Very Rich",
    diagnosticSpecies:["Hydrophyllum virginianum","Osmorhiza claytoni","Caulophyllum thalictroides",
      "Actaea rubra","Sanguinaria canadensis","Galium triflorum",
      "Trillium spp.","Circaea quadrisulcata","Hepatica acutiloba"]
  },
  // ── GROUP 5: Mesic to Wet-Mesic, Poor to Rich ────────────────────────────────
  {
    code:"AHI", group:5, regions:[3,4,5],
    fullName:"Acer saccharum / Hydrophyllum virginianum - Impatiens capensis",
    commonName:"Sugar Maple / Virginia Waterleaf - Jewelweed",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Impatiens capensis","Hydrophyllum virginianum","Osmorhiza claytoni",
      "Actaea rubra","Galium triflorum","Caulophyllum thalictroides",
      "Equisetum spp.","Onoclea sensibilis","Athyrium filix-femina"]
  },
  {
    code:"ACaI", group:5, regions:[3],
    fullName:"Acer saccharum / Caulophyllum thalictroides - Impatiens capensis",
    commonName:"Sugar Maple / Blue Cohosh - Jewelweed",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Impatiens capensis","Caulophyllum thalictroides","Osmorhiza claytoni",
      "Actaea rubra","Hydrophyllum virginianum","Equisetum spp.",
      "Athyrium filix-femina","Onoclea sensibilis"]
  },
  {
    code:"ASaI", group:5, regions:[1],
    fullName:"Acer saccharum / Sanguinaria canadensis - Impatiens capensis",
    commonName:"Sugar Maple / Bloodroot - Jewelweed",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Sanguinaria canadensis","Impatiens capensis","Hydrophyllum virginianum",
      "Hepatica acutiloba","Adiantum pedatum","Caulophyllum thalictroides",
      "Circaea quadrisulcata","Circaea alpina"]
  },
  {
    code:"ATAtOn", group:5, regions:[3,4,5],
    fullName:"Acer saccharum - Tsuga canadensis / Athyrium filix-femina - Onoclea sensibilis",
    commonName:"Sugar Maple - Eastern Hemlock / Lady Fern - Sensitive Fern",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Athyrium filix-femina","Onoclea sensibilis","Equisetum spp.",
      "Impatiens capensis","Galium triflorum","Dryopteris spinulosa",
      "Cornus canadensis","Rubus pubescens"]
  },
  {
    code:"ASnMi", group:5, regions:[2],
    fullName:"Acer saccharum / Sanicula spp. - Mitchella repens",
    commonName:"Sugar Maple / Snakeroot - Partridgeberry",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Mitchella repens","Sanicula spp.","Viola pubescens",
      "Arisaema atrorubens","Osmorhiza claytoni","Trillium spp.","Smilacina racemosa"]
  },
  {
    code:"AAtRp", group:5, regions:[2],
    fullName:"Acer saccharum / Athyrium filix-femina - Rubus pubescens",
    commonName:"Sugar Maple / Lady Fern - Dwarf Raspberry",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Athyrium filix-femina","Rubus pubescens","Cornus canadensis",
      "Equisetum spp.","Onoclea sensibilis","Maianthemum canadense",
      "Dryopteris spinulosa","Impatiens capensis"]
  },
  {
    code:"TMC", group:5, regions:[3,4,5],
    fullName:"Tsuga canadensis / Maianthemum canadense - Coptis groenlandica",
    commonName:"Eastern Hemlock / Wild Lily-of-the-Valley - Goldthread",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Coptis groenlandica","Maianthemum canadense","Cornus canadensis",
      "Linnaea borealis","Lycopodium lucidulum","Dryopteris spinulosa",
      "Trillium spp.","Rubus pubescens","Clintonia borealis"]
  },
  {
    code:"ArAbCo", group:5, regions:[3],
    fullName:"Acer rubrum - Abies balsamea / Cornus canadensis",
    commonName:"Red Maple - Balsam Fir / Bunchberry",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Cornus canadensis","Rubus pubescens","Maianthemum canadense",
      "Coptis groenlandica","Clintonia borealis","Lycopodium lucidulum",
      "Equisetum spp.","Onoclea sensibilis","Dryopteris spinulosa"]
  },
  {
    code:"ArAbSn", group:5, regions:[2],
    fullName:"Acer rubrum - Abies balsamea / Sanicula spp.",
    commonName:"Red Maple - Balsam Fir / Snakeroot",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Sanicula spp.","Cornus canadensis","Rubus pubescens",
      "Viola pubescens","Osmorhiza claytoni","Trillium spp.",
      "Viburnum rafinesquianum","Agrimonia gryposepala"]
  },
  {
    code:"ArVRp", group:5, regions:[1],
    fullName:"Acer rubrum / Vaccinium spp. - Rubus pubescens",
    commonName:"Red Maple / Blueberry - Dwarf Raspberry",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Rubus pubescens","Vaccinium angustifolium","Cornus canadensis",
      "Lycopodium clavatum","Lycopodium complanatum","Diervilla lonicera",
      "Equisetum spp.","Onoclea sensibilis"]
  },
  {
    code:"ArAbVCo", group:5, regions:[2],
    fullName:"Acer rubrum - Abies balsamea / Vaccinium spp. - Cornus canadensis",
    commonName:"Red Maple - Balsam Fir / Blueberry - Bunchberry",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Vaccinium angustifolium","Vaccinium myrtilloides","Cornus canadensis",
      "Coptis groenlandica","Rubus pubescens","Maianthemum canadense",
      "Linnaea borealis","Lycopodium lucidulum"]
  },
  {
    code:"ArAbVC", group:5, regions:[3,4],
    fullName:"Acer rubrum - Abies balsamea / Vaccinium spp. - Coptis groenlandica",
    commonName:"Red Maple - Balsam Fir / Blueberry - Goldthread",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Coptis groenlandica","Vaccinium angustifolium","Vaccinium myrtilloides",
      "Cornus canadensis","Maianthemum canadense","Linnaea borealis",
      "Rubus pubescens","Lycopodium lucidulum"]
  },
  {
    code:"PArVRh", group:5, regions:[5],
    fullName:"Pinus strobus - Acer rubrum / Vaccinium angustifolium - Rubus hispidus",
    commonName:"White Pine - Red Maple / Blueberry - Swamp Dewberry",
    groupDesc:"Mesic to Wet-Mesic, Poor to Rich",
    diagnosticSpecies:["Rubus hispidus","Vaccinium angustifolium","Cornus canadensis",
      "Rubus pubescens","Equisetum spp.","Onoclea sensibilis",
      "Maianthemum canadense","Coptis groenlandica"]
  }
];


// ── CENTRAL & SOUTHERN WISCONSIN (Kotar & Burger 1996) ──
const HABITAT_TYPES_SOUTH = [
  {
    code:"PVGy", group:1, regions:[6,7,"B"],
    fullName:"Pinus strobus / Vaccinium angustifolium - Gaylussacia baccata",
    commonName:"White Pine / Blueberry - Black Huckleberry",
    groupDesc:"Dry; White pine series (sandy, nutrient-poor to medium)",
    diagnosticSpecies:["Gaylussacia baccata","Pteridium aquilinum","Vaccinium angustifolium","Maianthemum canadense","Gaultheria procumbens","Melampyrum lineare"]
  },
  {
    code:"PVCr", group:1, regions:[6,7],
    fullName:"Pinus strobus / Vaccinium angustifolium - Cornus racemosa",
    commonName:"White Pine / Blueberry - Gray Dogwood",
    groupDesc:"Dry; White pine series (sandy, nutrient-poor to medium)",
    diagnosticSpecies:["Cornus racemosa","Amorpha canescens","Prunus virginiana","Vitis riparia","Dryopteris spinulosa","Ilex verticillata","Parthenocissus quinquefolia","Aralia nudicaulis","Vaccinium angustifolium"]
  },
  {
    code:"PVG", group:1, regions:[9],
    fullName:"Pinus strobus / Vaccinium angustifolium - Gaultheria procumbens",
    commonName:"White Pine / Blueberry - Wintergreen",
    groupDesc:"Dry; White pine series (sandy, nutrient-poor to medium)",
    diagnosticSpecies:["Gaultheria procumbens","Aronia melanocarpa","Rubus hispidus","Gaylussacia baccata","Aralia nudicaulis","Maianthemum canadense","Anemone quinquefolia","Vaccinium angustifolium"]
  },
  {
    code:"PEu", group:1, regions:[9],
    fullName:"Pinus strobus / Euphorbia corollata",
    commonName:"White Pine / Flowering Spurge",
    groupDesc:"Dry; White pine series (sandy, nutrient-poor to medium)",
    diagnosticSpecies:["Euphorbia corollata","Smilacina stellata","Amorpha canescens","Chimaphila umbellata","Vaccinium angustifolium"]
  },
  {
    code:"PVHa", group:2, regions:[6],
    fullName:"Pinus strobus / Vaccinium angustifolium - Hamamelis virginiana",
    commonName:"White Pine / Blueberry - Witch Hazel",
    groupDesc:"Dry to dry-mesic, seasonal groundwater; White pine series",
    diagnosticSpecies:["Hamamelis virginiana","Diervilla lonicera","Viburnum acerifolium","Aster macrophyllus","Vaccinium angustifolium","Gaultheria procumbens"]
  },
  {
    code:"PVRh", group:2, regions:[6,7],
    fullName:"Pinus strobus / Vaccinium angustifolium - Rubus hispidus",
    commonName:"White Pine / Blueberry - Swamp Dewberry",
    groupDesc:"Dry to dry-mesic, seasonal groundwater; White pine series",
    diagnosticSpecies:["Rubus hispidus","Coptis groenlandica","Clintonia borealis","Osmunda cinnamomea","Symplocarpus foetidus","Mitchella repens","Osmunda claytoniana","Cornus canadensis","Lycopodium obscurum","Vaccinium angustifolium"]
  },
  {
    code:"ArDe-V", group:3, regions:[6,7,"B"],
    fullName:"Acer rubrum / Desmodium nudiflorum - Vaccinium angustifolium variant",
    commonName:"Red Maple / Tick Trefoil - Blueberry variant",
    groupDesc:"Dry-mesic; Red maple series",
    diagnosticSpecies:["Vaccinium angustifolium","Lysimachia quadrifolia","Hepatica americana","Parthenocissus quinquefolia","Desmodium nudiflorum","Amelanchier spp.","Gaylussacia baccata","Cornus racemosa","Aralia nudicaulis","Quercus alba","Apocynum androsaemifolium"]
  },
  {
    code:"ArCi", group:3, regions:[6],
    fullName:"Acer rubrum / Circaea quadrisulcata",
    commonName:"Red Maple / Enchanter's Nightshade",
    groupDesc:"Dry-mesic; Red maple series",
    diagnosticSpecies:["Circaea quadrisulcata","Acer rubrum","Pteridium aquilinum","Maianthemum canadense","Vaccinium angustifolium"]
  },
  {
    code:"ArCi-Ph", group:3, regions:[6,7],
    fullName:"Acer rubrum / Circaea quadrisulcata - Phryma leptostachya variant",
    commonName:"Red Maple / Enchanter's Nightshade - Lopseed variant",
    groupDesc:"Dry-mesic; Red maple series",
    diagnosticSpecies:["Phryma leptostachya","Sanicula marilandica","Sambucus pubens","Desmodium nudiflorum","Uvularia grandiflora","Aralia nudicaulis","Carya ovata","Circaea quadrisulcata","Arisaema atrorubens","Geranium maculatum"]
  },
  {
    code:"AArVb", group:3, regions:[6],
    fullName:"Acer saccharum - Acer rubrum / Viburnum acerifolium",
    commonName:"Sugar Maple - Red Maple / Maple-leaved Viburnum",
    groupDesc:"Dry-mesic; Red maple series",
    diagnosticSpecies:["Viburnum acerifolium","Thalictrum dioicum","Polygonatum pubescens","Acer saccharum","Tilia americana","Ostrya virginiana","Trillium grandiflorum","Quercus rubra"]
  },
  {
    code:"AArL", group:3, regions:["B"],
    fullName:"Acer saccharum - Acer rubrum / Lysimachia quadrifolia",
    commonName:"Sugar Maple - Red Maple / Whorled Loosestrife",
    groupDesc:"Dry-mesic; Red maple series",
    diagnosticSpecies:["Lysimachia quadrifolia","Apocynum androsaemifolium","Antennaria neglecta","Vitis riparia","Rosa spp.","Vaccinium angustifolium","Gaylussacia baccata","Aralia nudicaulis"]
  },
  {
    code:"AQVb-Gr", group:3, regions:[9],
    fullName:"Acer saccharum - Quercus rubra / Viburnum acerifolium - Geranium maculatum variant",
    commonName:"Sugar Maple - Red Oak / Maple-leaved Viburnum - Wild Geranium variant",
    groupDesc:"Dry-mesic; Red maple series",
    diagnosticSpecies:["Viburnum acerifolium","Sanicula marilandica","Polygonatum pubescens","Mitchella repens","Hepatica americana","Aster macrophyllus","Hamamelis virginiana","Dryopteris spinulosa","Geranium maculatum","Quercus rubra"]
  },
  {
    code:"ArDe", group:3, regions:[9],
    fullName:"Acer rubrum / Desmodium glutinosum",
    commonName:"Red Maple / Pointed-leaved Tick Trefoil",
    groupDesc:"Dry-mesic; Red maple series",
    diagnosticSpecies:["Desmodium glutinosum","Helianthus strumosus","Prenanthes alba","Pteridium aquilinum","Apocynum androsaemifolium","Amorpha canescens","Smilacina stellata","Euphorbia corollata"]
  },
  {
    code:"AFrDe(Vb)", group:4, regions:[11],
    fullName:"Acer saccharum - Fraxinus americana / Desmodium glutinosum - Viburnum phase",
    commonName:"Sugar Maple - White Ash / Tick Trefoil - Viburnum phase",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash (post-savanna phases)",
    diagnosticSpecies:["Crataegus spp.","Cornus racemosa","Viburnum lentago","Viburnum rafinesquianum","Desmodium glutinosum","Amphicarpa bracteata","Uvularia grandiflora","Triosteum aurantiacum"]
  },
  {
    code:"ATiFrVb(Cr)", group:4, regions:[10],
    fullName:"Acer saccharum - Tilia americana - Fraxinus americana / Viburnum - Cornus phase",
    commonName:"Sugar Maple - Basswood - White Ash / Viburnum - Dogwood phase",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash (post-savanna phases)",
    diagnosticSpecies:["Cornus racemosa","Rhamnus cathartica","Viburnum lentago","Viburnum rafinesquianum","Viburnum acerifolium"]
  },
  {
    code:"ATiFrCa(O)", group:4, regions:[10],
    fullName:"Acer saccharum - Tilia americana - Fraxinus americana / Caulophyllum - Osmorhiza phase",
    commonName:"Sugar Maple - Basswood - White Ash / Blue Cohosh - Sweet Cicely phase",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash (post-savanna phases)",
    diagnosticSpecies:["Osmorhiza claytoni","Phryma leptostachya","Botrychium virginianum","Desmodium glutinosum","Sanicula marilandica","Cornus racemosa","Rosa spp.","Viola pensylvanica"]
  },
  {
    code:"ATiDe(Pr)", group:4, regions:[7],
    fullName:"Acer saccharum - Tilia americana / Desmodium - Prunus serotina phase",
    commonName:"Sugar Maple - Basswood / Tick Trefoil - Black Cherry phase",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash (post-savanna phases)",
    diagnosticSpecies:["Carya cordiformis","Carya ovata","Desmodium nudiflorum","Corylus cornuta","Cornus racemosa","Prunus serotina","Rubus spp."]
  },
  {
    code:"ATiCr(O)", group:4, regions:[8],
    fullName:"Acer saccharum - Tilia americana / Cornus - Osmorhiza phase",
    commonName:"Sugar Maple - Basswood / Dogwood - Sweet Cicely phase",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash (post-savanna phases)",
    diagnosticSpecies:["Osmorhiza claytoni","Phryma leptostachya","Botrychium virginianum","Lysimachia quadrifolia","Aralia nudicaulis","Uvularia grandiflora","Cornus racemosa","Viburnum lentago","Rhus radicans"]
  },
  {
    code:"ATiCr(As)", group:4, regions:[8],
    fullName:"Acer saccharum - Tilia americana / Cornus - Arisaema phase",
    commonName:"Sugar Maple - Basswood / Dogwood - Jack-in-the-pulpit phase",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash (post-savanna phases)",
    diagnosticSpecies:["Arisaema atrorubens","Viburnum lentago","Cornus racemosa","Rhus radicans","Aralia nudicaulis"]
  },
  {
    code:"ATiAs(De)", group:4, regions:[8],
    fullName:"Acer saccharum - Tilia americana / Arisaema - Desmodium phase",
    commonName:"Sugar Maple - Basswood / Jack-in-the-pulpit - Tick Trefoil phase",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash (post-savanna phases)",
    diagnosticSpecies:["Laportea canadensis","Desmodium glutinosum","Sanguinaria canadensis","Cryptotaenia canadensis","Hydrophyllum virginianum","Caulophyllum thalictroides","Arisaema atrorubens","Viola pubescens"]
  },
  {
    code:"AFrDeO", group:5, regions:[11],
    fullName:"Acer saccharum - Fraxinus americana / Desmodium - Osmorhiza claytoni",
    commonName:"Sugar Maple - White Ash / Tick Trefoil - Sweet Cicely",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Sanicula marilandica","Osmorhiza claytoni","Phryma leptostachya","Viola pensylvanica","Geum canadense","Actaea rubra","Hepatica acutiloba","Aralia nudicaulis"]
  },
  {
    code:"AFrDe", group:5, regions:[11],
    fullName:"Acer saccharum - Fraxinus americana / Desmodium glutinosum",
    commonName:"Sugar Maple - White Ash / Pointed-leaved Tick Trefoil",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Aralia nudicaulis","Caulophyllum thalictroides","Desmodium glutinosum","Sanicula marilandica","Actaea rubra","Hepatica acutiloba","Osmorhiza claytoni","Amphicarpa bracteata"]
  },
  {
    code:"ATiFrVb", group:5, regions:[10],
    fullName:"Acer saccharum - Tilia americana - Fraxinus americana / Viburnum acerifolium",
    commonName:"Sugar Maple - Basswood - White Ash / Maple-leaved Viburnum",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Viburnum acerifolium","Viburnum lentago","Viburnum rafinesquianum","Acer saccharum","Tilia americana","Ostrya virginiana","Trillium grandiflorum"]
  },
  {
    code:"ATiFrCi", group:5, regions:[9],
    fullName:"Acer saccharum - Tilia americana - Fraxinus americana / Circaea quadrisulcata",
    commonName:"Sugar Maple - Basswood - White Ash / Enchanter's Nightshade",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Carya ovata","Dioscorea villosa","Cornus racemosa","Arisaema atrorubens","Geum canadense","Circaea quadrisulcata","Osmorhiza claytoni"]
  },
  {
    code:"ATiFrCa", group:5, regions:[10],
    fullName:"Acer saccharum - Tilia americana - Fraxinus americana / Caulophyllum thalictroides",
    commonName:"Sugar Maple - Basswood - White Ash / Blue Cohosh",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Acer saccharum","Tilia americana","Fraxinus americana","Caulophyllum thalictroides","Sanguinaria canadensis","Hydrophyllum virginianum","Viola pensylvanica","Osmorhiza claytoni"]
  },
  {
    code:"ATiDe", group:5, regions:[7],
    fullName:"Acer saccharum - Tilia americana / Desmodium glutinosum",
    commonName:"Sugar Maple - Basswood / Pointed-leaved Tick Trefoil",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Acer saccharum","Tilia americana","Fraxinus americana","Ostrya virginiana","Botrychium virginianum","Actaea rubra","Solidago flexicaulis","Desmodium nudiflorum"]
  },
  {
    code:"ATiDe-Ha", group:5, regions:["B"],
    fullName:"Acer saccharum - Tilia americana / Desmodium - Hamamelis virginiana variant",
    commonName:"Sugar Maple - Basswood / Tick Trefoil - Witch Hazel variant",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Adiantum pedatum","Arisaema atrorubens","Hamamelis virginiana","Polygonatum pubescens","Sanguinaria canadensis","Dryopteris spinulosa","Ribes spp.","Viola pubescens","Podophyllum peltatum","Hepatica acutiloba","Tilia americana","Acer saccharum"]
  },
  {
    code:"ATiDe-As", group:5, regions:["B"],
    fullName:"Acer saccharum - Tilia americana / Desmodium - Arisaema variant",
    commonName:"Sugar Maple - Basswood / Tick Trefoil - Jack-in-the-pulpit variant",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Botrychium virginianum","Cryptotaenia canadensis","Desmodium glutinosum","Geranium maculatum","Smilacina racemosa","Viola pubescens","Aralia nudicaulis","Vitis riparia","Parthenocissus quinquefolia"]
  },
  {
    code:"ATiSa", group:5, regions:[7],
    fullName:"Acer saccharum - Tilia americana / Sanguinaria canadensis",
    commonName:"Sugar Maple - Basswood / Bloodroot",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Desmodium glutinosum","Vitis riparia","Sanguinaria canadensis","Caulophyllum thalictroides"]
  },
  {
    code:"ATiSa-De", group:5, regions:[6],
    fullName:"Acer saccharum - Tilia americana / Sanguinaria - Desmodium variant",
    commonName:"Sugar Maple - Basswood / Bloodroot - Tick Trefoil variant",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Desmodium glutinosum","Aster macrophyllus","Prunus serotina","Smilax herbacea","Ostrya virginiana","Geranium maculatum","Sanguinaria canadensis","Solidago flexicaulis","Hepatica acutiloba"]
  },
  {
    code:"ATiCa", group:5, regions:[7],
    fullName:"Acer saccharum - Tilia americana / Caulophyllum thalictroides",
    commonName:"Sugar Maple - Basswood / Blue Cohosh",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Asarum canadense","Caulophyllum thalictroides","Sanguinaria canadensis","Carpinus caroliniana","Polygonatum pubescens","Hepatica acutiloba","Mitella diphylla","Trillium grandiflorum","Circaea quadrisulcata"]
  },
  {
    code:"ATiCa-Al", group:5, regions:["B"],
    fullName:"Acer saccharum - Tilia americana / Caulophyllum - Allium tricoccum variant",
    commonName:"Sugar Maple - Basswood / Blue Cohosh - Wild Leek variant",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Allium tricoccum","Hepatica acutiloba","Mitella diphylla","Trillium grandiflorum","Caulophyllum thalictroides","Hamamelis virginiana","Cryptotaenia canadensis","Hydrophyllum virginianum"]
  },
  {
    code:"ATiCa-La", group:5, regions:[6],
    fullName:"Acer saccharum - Tilia americana / Caulophyllum - Laportea canadensis variant",
    commonName:"Sugar Maple - Basswood / Blue Cohosh - Wood Nettle variant",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Laportea canadensis","Caulophyllum thalictroides","Sanguinaria canadensis","Hepatica acutiloba","Mitella nuda","Ranunculus hispidus","Solidago flexicaulis"]
  },
  {
    code:"ATiH", group:5, regions:[8],
    fullName:"Acer saccharum - Tilia americana / Hydrophyllum virginianum",
    commonName:"Sugar Maple - Basswood / Virginia Waterleaf",
    groupDesc:"Dry-mesic to mesic; Sugar maple\u2013Basswood / \u2013White ash series",
    diagnosticSpecies:["Hepatica acutiloba","Hydrophyllum virginianum","Acer saccharum","Sanguinaria canadensis","Caulophyllum thalictroides","Viola pubescens"]
  },
  {
    code:"AFAs", group:6, regions:[11],
    fullName:"Acer saccharum - Fagus grandifolia / Arisaema atrorubens",
    commonName:"Sugar Maple - American Beech / Jack-in-the-pulpit",
    groupDesc:"Mesic; Sugar maple\u2013American beech series",
    diagnosticSpecies:["Fagus grandifolia","Arisaema atrorubens","Sambucus pubens","Allium tricoccum","Hydrophyllum virginianum","Sanguinaria canadensis","Solidago flexicaulis","Geranium maculatum","Vitis riparia","Thalictrum dioicum"]
  },
  {
    code:"AFAs-O", group:6, regions:[11],
    fullName:"Acer saccharum - Fagus grandifolia / Arisaema - Osmorhiza claytoni variant",
    commonName:"Sugar Maple - American Beech / Jack-in-the-pulpit - Sweet Cicely variant",
    groupDesc:"Mesic; Sugar maple\u2013American beech series",
    diagnosticSpecies:["Fagus grandifolia","Osmorhiza claytoni","Phryma leptostachya","Hepatica acutiloba","Arisaema atrorubens","Sanguinaria canadensis"]
  },
  {
    code:"AFH", group:6, regions:[11],
    fullName:"Acer saccharum - Fagus grandifolia / Hydrophyllum virginianum",
    commonName:"Sugar Maple - American Beech / Virginia Waterleaf",
    groupDesc:"Mesic; Sugar maple\u2013American beech series",
    diagnosticSpecies:["Fagus grandifolia","Hydrophyllum virginianum","Carpinus caroliniana","Fragaria virginiana","Hamamelis virginiana","Viburnum lentago","Solidago flexicaulis","Allium tricoccum","Arisaema atrorubens"]
  },
  {
    code:"AFTD", group:7, regions:[11],
    fullName:"Acer saccharum - Fagus grandifolia - Tsuga canadensis / Dryopteris spinulosa",
    commonName:"Sugar Maple - Beech - Hemlock / Spinulose Shield Fern",
    groupDesc:"Mesic; Sugar maple\u2013Beech\u2013Hemlock series",
    diagnosticSpecies:["Tsuga canadensis","Betula alleghaniensis","Fagus grandifolia","Mitchella repens","Lonicera canadensis","Carpinus caroliniana","Hamamelis virginiana","Dryopteris spinulosa"]
  },
  {
    code:"ATTr", group:7, regions:["B"],
    fullName:"Acer saccharum - Tsuga canadensis / Trientalis borealis",
    commonName:"Sugar Maple - Hemlock / Starflower",
    groupDesc:"Mesic; Sugar maple\u2013Hemlock (Baraboo; beech absent)",
    diagnosticSpecies:["Tsuga canadensis","Betula alleghaniensis","Trientalis borealis","Dryopteris phegopteris","Circaea alpina","Lycopodium lucidulum","Aster macrophyllus","Mitchella repens"]
  }
];

const REGION_INFO_SOUTH = {
  6: "Western sandstone / Driftless margin. Sandy outwash and loess over sandstone; historically oak savanna, oak forest, and southern mesic forest.",
  7: "Central Driftless Area: La Crosse, Monroe, Vernon, Crawford, Richland, Sauk Counties. Unglaciated coulee country \u2014 the longest, steepest slopes in the state.",
  8: "Southernmost Driftless Area: Grant, Iowa, Lafayette Counties. Loess (1\u20134 ft) over cherty red clay on dolomite ridges.",
  9: "Central Plains / Central Sand Plains: Adams, Marquette, Waushara (+ Juneau, Wood, Portage, Waupaca, Green). Sandy lake-plain and outwash.",
  10: "SE Wisconsin (13 counties): incl. Winnebago, Fond du Lac, Columbia, Dane, Green, west to the Lake Michigan tier. Glaciated calcareous till.",
  11: "Lake Michigan shore: Milwaukee, Ozaukee, Sheboygan, Calumet, Manitowoc, Outagamie, Brown, Kewaunee. East of the tension zone; American beech enters; lacustrine clays.",
  B: "Baraboo Hills (Sauk County): quartzite ranges with cool, moist microclimates supporting relict hemlock and yellow birch. Beech is absent."
};

const REGION_OPTIONS = {
  north: [
    {v:"0", t:"All Regions (no filter)"},
    {v:"1", t:"Region 1 \u2014 Burnett, Washburn, Polk, Barron"},
    {v:"2", t:"Region 2 \u2014 Douglas, Bayfield, Ashland, Sawyer, Price, Iron"},
    {v:"3", t:"Region 3 \u2014 Vilas, Oneida, Lincoln, Taylor, Langlade, Forest, Florence, Marathon, Clark, Rusk, Sawyer (E)"},
    {v:"4", t:"Region 4 \u2014 Marinette, Oconto, Menominee, Shawano, Outagamie + Door Peninsula"},
    {v:"5", t:"Region 5 \u2014 Clark, Marathon, Wood, Portage, Waupaca, Langlade (S), Lincoln (S)"},
    {v:"door", t:"Door Peninsula (special)"}
  ],
  south: [
    {v:"0", t:"All Regions (no filter)"},
    {v:"6", t:"Region 6 \u2014 Western sandstone / Driftless margin"},
    {v:"7", t:"Region 7 \u2014 Central Driftless (La Crosse, Monroe, Vernon, Crawford, Richland, Sauk)"},
    {v:"8", t:"Region 8 \u2014 Southern Driftless (Grant, Iowa, Lafayette)"},
    {v:"9", t:"Region 9 \u2014 Central Sand Plains (Adams, Marquette, Waushara\u2026)"},
    {v:"10", t:"Region 10 \u2014 SE Wisconsin till plains (Dane, Columbia, Fond du Lac\u2026)"},
    {v:"11", t:"Region 11 \u2014 Lake Michigan shore (Milwaukee \u2192 Kewaunee)"},
    {v:"B", t:"Baraboo Hills (special)"}
  ]
};

let ACTIVE_TYPES = HABITAT_TYPES;
let ACTIVE_REGION_INFO = REGION_INFO;
let ACTIVE_PROVINCE = 'north';
let NAME_MODE = 'common';
let LAST_SCORES = [];
let LAST_REGION = '0';

const GROUP_COLORS = ['', 'ht-g1', 'ht-g1', 'ht-g2', 'ht-g3', 'ht-g4', 'ht-g5', 'ht-g5'];

function norm(s){ return s.toLowerCase().trim().replace(/[^a-z0-9 ]/g, ''); }

const SCI_TO_COMMON = {};
document.querySelectorAll('.species-table tbody tr').forEach(row => {
  const cb = row.querySelector('input[name="species"]');
  const lbl = row.querySelector('.col-common label');
  if (!lbl) return;
  const common = lbl.textContent.trim();
  const sciKey = norm(row.dataset.scientific || (cb ? cb.value : ''));
  if (sciKey && !SCI_TO_COMMON[sciKey]) SCI_TO_COMMON[sciKey] = common;
  if (cb && cb.value) {
    const valKey = norm(cb.value);
    if (valKey && !SCI_TO_COMMON[valKey]) SCI_TO_COMMON[valKey] = common;
  }
});
Object.assign(SCI_TO_COMMON, {
  'vaccinium myrtilloides': 'Velvetleaf/Low Sweet Blueberry',
  'trillium spp': 'Trillium',
  'sanicula spp': 'Black Snakeroot',
  'cladina rangiferina mitis': 'Reindeer Moss'
});

function formatSpeciesName(sciName){
  if (NAME_MODE === 'scientific') return sciName;
  return SCI_TO_COMMON[norm(sciName)] || sciName;
}

function toCommonName(sciName){
  return SCI_TO_COMMON[norm(sciName)] || sciName;
}

const GROUP_PROFILES = {
  north: {
    1: {
      moistureNutrient: "Very Dry to Dry, Poor",
      soil: "Deep outwash sands / loamy sands; low water-holding capacity.",
      management: "Best suited for Jack Pine, Red Pine, White Pine, and Scrub/Pin Oak; low shrub competition."
    },
    2: {
      moistureNutrient: "Dry to Dry-Mesic, Poor to Medium",
      soil: "Loamy sands to light sandy loams.",
      management: "Prime White Pine, Red Pine, Red Oak, and Aspen production; Red Maple common in understory, moderate shrub competition."
    },
    3: {
      moistureNutrient: "Dry-Mesic, Poor to Rich",
      soil: "Sandy loams to silt loams, well-drained.",
      management: "Excellent Red Oak, White Pine, Sugar Maple, and Aspen growth; Sugar Maple tends to dominate advance regeneration without disturbance."
    },
    4: {
      moistureNutrient: "Mesic, Medium to Very Rich",
      soil: "Well-drained silt loams and rich loams.",
      management: "High-productivity Northern Hardwoods (Sugar Maple, Basswood, White Ash, Yellow Birch, Hemlock/Beech); heavy shade and strong hardwood regeneration competition."
    },
    5: {
      moistureNutrient: "Mesic to Wet-Mesic, Poor to Rich",
      soil: "Somewhat poorly drained loams/silts or perched seasonal water table.",
      management: "Red Maple, Balsam Fir, Hemlock, Yellow Birch, White Pine, and Ash; watch for seasonal rutting/compaction and sedge/fern competition after heavy harvest."
    }
  },
  south: {
    1: {
      moistureNutrient: "Dry, Poor to Medium",
      soil: "Sandy lake-plain and outwash sands.",
      management: "White Pine, Red Pine, Black/White/Pin Oak; drought-prone, low understory competition."
    },
    2: {
      moistureNutrient: "Dry to Dry-Mesic, Seasonal Groundwater",
      soil: "Sands with high seasonal water table.",
      management: "Strong White Pine, Red Maple, and Swamp White/Red Oak growth; monitor spring soil wetness during harvest."
    },
    3: {
      moistureNutrient: "Dry-Mesic, Medium",
      soil: "Fine sandy loams to light silt loams.",
      management: "Productive White Oak, Red Oak, White Pine, and Hickories; Red Maple aggressive in midstory without fire or thinning."
    },
    4: {
      moistureNutrient: "Dry-Mesic to Mesic, Post-Savanna Phases",
      soil: "Rich silt loams/loess with dense shrub layer (Dogwood/Viburnum) from historic oak savanna release.",
      management: "High Red/White Oak, Walnut, and Hardwood growth potential, but requires aggressive understory control to regenerate oak."
    },
    5: {
      moistureNutrient: "Dry-Mesic to Mesic, Medium to Very Rich",
      soil: "Deep, well-drained silt loams (loess/calcareous till).",
      management: "Top-tier Sugar Maple, Basswood, Red Oak, Black Walnut, and White Ash productivity; rapid shade-tolerant hardwood takeover without oak shelterwood/release."
    },
    6: {
      moistureNutrient: "Mesic, Rich — Lake Michigan Beech-Maple",
      soil: "Lacustrine clays and silty loams east of tension zone.",
      management: "Sugar Maple, American Beech, Basswood, and Red Oak; strong shade-tolerant regeneration."
    },
    7: {
      moistureNutrient: "Mesic, Cool Microclimate — Hemlock-Beech/Baraboo",
      soil: "Cool, moist slopes and silty/quartzite soils.",
      management: "Relict Eastern Hemlock, Yellow Birch, Sugar Maple (and Beech in Region 11); prioritize canopy moisture retention and deer browse protection for hemlock/birch."
    }
  }
};

function deriveOverstory(fullName){
  const prefix = (fullName || '').split('/')[0].trim();
  if (!prefix) return '';
  const map = [
    ['Pinus strobus', 'Eastern White Pine'],
    ['Acer rubrum', 'Red Maple'],
    ['Acer saccharum', 'Sugar Maple'],
    ['Tsuga canadensis', 'Eastern Hemlock'],
    ['Fagus grandifolia', 'American Beech'],
    ['Tilia americana', 'Basswood'],
    ['Fraxinus americana', 'White Ash'],
    ['Abies balsamea', 'Balsam Fir'],
    ['Quercus', 'Oak']
  ];
  const names = [];
  prefix.split(/\s+-\s+/).forEach(part => {
    const p = part.trim();
    const hit = map.find(([key]) => p === key || p.startsWith(key + ' '));
    const label = hit ? hit[1] : p;
    if (label && !names.includes(label)) names.push(label);
  });
  return names.join(', ');
}

function covWeight(cov){
  if (cov === 4) return 1.0;
  if (cov === 3) return 0.85;
  if (cov === 2) return 0.65;
  return 0.5;
}

function getCheckedSpecies(){
  return Array.from(document.querySelectorAll('input[name="species"]:checked')).map(b => {
    const suffix = b.id.slice(3);
    const cv = document.getElementById('cv-' + suffix);
    let val = b.value;
    if (val && val.startsWith('custom-')) {
      const sn = document.getElementById('sn-' + suffix);
      if (sn && sn.value.trim()) val = sn.value.trim();
    }
    return { value: val, cov: (cv && cv.value) ? parseInt(cv.value, 10) : 0 };
  });
}

function regionMatches(ht, sel){
  if (sel === '0') return true;
  if (sel === 'door') return ht.regions.includes('door');
  if (sel === 'B') return ht.regions.includes('B');
  const n = parseInt(sel, 10);
  return ht.regions.includes(n) || (ACTIVE_PROVINCE === 'north' && ht.regions.includes('door'));
}

function speciesMatches(dsn, cn){
  if (cn === dsn) return true;
  if (dsn === 'vaccinium myrtilloides' && cn === 'vaccinium angustifolium') return true;
  const dsParts = dsn.split(' ');
  const cnParts = cn.split(' ');
  if (dsParts.length === 2 && dsParts[1] === 'spp' && cnParts[0] === dsParts[0]) return true;
  if (cnParts.length === 2 && cnParts[1] === 'spp' && dsParts[0] === cnParts[0]) return true;
  return false;
}

function scoreHT(ht, checked){
  const matches = [];
  const missing = [];
  let covSum = 0;
  let covWeightSum = 0;
  for (const ds of ht.diagnosticSpecies) {
    const dsn = norm(ds);
    let matched = false;
    let bestCov = 0;
    for (const c of checked) {
      if (speciesMatches(dsn, c.n)) {
        matched = true;
        if ((c.cov || 0) > bestCov) bestCov = (c.cov || 0);
      }
    }
    if (matched) {
      matches.push({ ds, cov: bestCov });
      covSum += bestCov;
      covWeightSum += covWeight(bestCov);
    } else {
      missing.push(ds);
    }
  }
  const total = ht.diagnosticSpecies.length;
  const pct = (total > 0 && matches.length > 0)
    ? Math.round(100 * (0.80 * (matches.length / total) + 0.20 * (covWeightSum / total)))
    : 0;
  return { pct, matches, missing, total, covSum };
}

function formatRegions(regions){
  return regions.map(r => `<span class="ht-region-tag">${r === 'door' ? 'Door' : r === 'B' ? 'BH' : ('R' + r)}</span>`).join('');
}

function syncPrintSelectedRow(){
  const tbody = document.getElementById('ht-tbody');
  if (!tbody) return;
  const rows = Array.from(tbody.querySelectorAll('tr[data-ht-code]'));
  if (rows.length === 0) return;
  const htInput = document.getElementById('habitat-type');
  const targetCode = htInput ? htInput.value.trim().toLowerCase() : '';
  let matchedRow = null;
  if (targetCode) {
    matchedRow = rows.find(r => (r.dataset.htCode || '').toLowerCase() === targetCode) || null;
  }
  const chosen = matchedRow || rows[0];
  rows.forEach(r => r.classList.toggle('ht-print-selected', r === chosen));
}

function renderConfidenceBanner(selectedRegion){
  const el = document.getElementById('ht-confidence');
  if (!el) return;
  const groundCount = document.querySelectorAll('#table-herbs input[name="species"]:checked, #table-shrubs input[name="species"]:checked').length;
  el.textContent = '';
  el.className = '';
  const pill = document.createElement('span');
  if (groundCount < 5) {
    el.classList.add('is-low');
    pill.textContent = '⚠️ Low confidence — check at least 6–8 groundflora species for reliable Kotar keying (' + groundCount + ' checked)';
  } else if (groundCount <= 8) {
    el.classList.add('is-moderate');
    pill.textContent = 'ℹ️ Moderate confidence (' + groundCount + ' groundflora species checked)';
  } else {
    el.classList.add('is-good');
    pill.textContent = '✅ Good sample size (' + groundCount + ' groundflora species checked)';
  }
  el.appendChild(pill);
  if (selectedRegion === '0') {
    const warn = document.createElement('span');
    warn.className = 'ht-region-warn';
    warn.textContent = '• Region is set to "All Regions" — select a specific Region above for narrower local results.';
    el.appendChild(warn);
  }
}

function renderTieBreaker(top){
  const el = document.getElementById('ht-tiebreaker');
  if (!el) return;
  if (!top || top.length < 2 || top[0].pct === 0 || top[1].pct === 0 || (top[0].pct - top[1].pct) > 15) {
    el.classList.add('is-hidden');
    el.textContent = '';
    return;
  }
  const ht1 = top[0].ht;
  const ht2 = top[1].ht;
  const set1 = new Set(ht1.diagnosticSpecies.map(norm));
  const set2 = new Set(ht2.diagnosticSpecies.map(norm));
  const favor1 = ht1.diagnosticSpecies.filter(ds => !set2.has(norm(ds))).map(toCommonName);
  const favor2 = ht2.diagnosticSpecies.filter(ds => !set1.has(norm(ds))).map(toCommonName);

  el.textContent = '';
  const title = document.createElement('div');
  title.className = 'ht-tb-title';
  title.textContent = `⚖️ Close Match Tie-Breaker: ${ht1.code} (${top[0].pct}%) vs. ${ht2.code} (${top[1].pct}%)`;
  el.appendChild(title);

  const line1 = document.createElement('div');
  line1.className = 'ht-tb-line';
  const strong1 = document.createElement('strong');
  strong1.textContent = 'Favors ' + ht1.code + ': ';
  line1.appendChild(strong1);
  line1.appendChild(document.createTextNode(favor1.length ? favor1.join(', ') : 'Shared indicator list (compare coverage/overstory)'));
  el.appendChild(line1);

  const line2 = document.createElement('div');
  line2.className = 'ht-tb-line';
  const strong2 = document.createElement('strong');
  strong2.textContent = 'Favors ' + ht2.code + ': ';
  line2.appendChild(strong2);
  line2.appendChild(document.createTextNode(favor2.length ? favor2.join(', ') : 'Shared indicator list (compare coverage/overstory)'));
  el.appendChild(line2);

  el.classList.remove('is-hidden');
}

function renderResults(scores, selectedRegion){
  const tbody = document.getElementById('ht-tbody');
  const msg = document.getElementById('ht-msg');
  const tbEl = document.getElementById('ht-tiebreaker');
  const resultsEl = document.getElementById('ht-results');
  tbody.innerHTML = '';

  const top = scores.slice(0, 8);
  if (top.length === 0 || top[0].pct === 0) {
    msg.textContent = 'No matching habitat types found for this region and species selection.';
    renderConfidenceBanner(selectedRegion);
    if (tbEl) {
      tbEl.classList.add('is-hidden');
      tbEl.textContent = '';
    }
    if (resultsEl) resultsEl.classList.remove('is-hidden');
    return;
  }

  const regionLabel = selectedRegion === '0' ? 'all regions'
    : selectedRegion === 'door' ? 'Door Peninsula'
    : selectedRegion === 'B' ? 'the Baraboo Hills'
    : 'Region ' + selectedRegion;
  msg.textContent = `Top matches for ${regionLabel}, sorted by composite match score (80% presence + 20% coverage):`;

  renderConfidenceBanner(selectedRegion);
  renderTieBreaker(top);

  const profMap = GROUP_PROFILES[ACTIVE_PROVINCE] || {};

  top.forEach((s, i) => {
    const ht = s.ht;
    const tr = document.createElement('tr');
    tr.dataset.htCode = ht.code;

    const tdRank = document.createElement('td');
    tdRank.setAttribute('data-label', 'Rank');
    tdRank.textContent = String(i + 1);
    tr.appendChild(tdRank);

    const tdType = document.createElement('td');
    tdType.setAttribute('data-label', 'Habitat type');
    const codeRow = document.createElement('span');
    codeRow.className = 'ht-code-row';
    const strongCode = document.createElement('strong');
    strongCode.textContent = ht.code;
    codeRow.appendChild(strongCode);

    const useBtn = document.createElement('button');
    useBtn.type = 'button';
    useBtn.className = 'ht-use-btn';
    useBtn.textContent = '✓ Use ' + ht.code;
    useBtn.addEventListener('click', function(){
      const htInput = document.getElementById('habitat-type');
      if (htInput) {
        htInput.value = ht.code;
        syncPrintSelectedRow();
        saveState();
        showToast('Applied "' + ht.code + '" to Habitat Type');
      }
    });
    codeRow.appendChild(useBtn);
    tdType.appendChild(codeRow);
    tdType.appendChild(document.createElement('br'));

    const spanCommon = document.createElement('span');
    spanCommon.className = 'ht-cell-common';
    spanCommon.textContent = ht.commonName;
    tdType.appendChild(spanCommon);
    tdType.appendChild(document.createElement('br'));

    const emFull = document.createElement('em');
    emFull.className = 'ht-cell-full';
    emFull.textContent = ht.fullName;
    tdType.appendChild(emFull);

    const prof = profMap[ht.group];
    const overstory = deriveOverstory(ht.fullName);
    if (prof || overstory) {
      const det = document.createElement('details');
      det.className = 'ht-mgmt-notes';
      if (i === 0) det.open = true;
      const sum = document.createElement('summary');
      sum.textContent = '📋 Soil & Management Notes';
      det.appendChild(sum);
      const body = document.createElement('div');
      body.className = 'ht-mgmt-body';

      const lineMN = document.createElement('div');
      const bMN = document.createElement('strong');
      bMN.textContent = 'Moisture / Nutrient: ';
      lineMN.appendChild(bMN);
      lineMN.appendChild(document.createTextNode(prof ? prof.moistureNutrient : ht.groupDesc));
      body.appendChild(lineMN);

      if (prof) {
        const lineSoil = document.createElement('div');
        const bSoil = document.createElement('strong');
        bSoil.textContent = 'Soils: ';
        lineSoil.appendChild(bSoil);
        lineSoil.appendChild(document.createTextNode(prof.soil));
        body.appendChild(lineSoil);

        const lineMgmt = document.createElement('div');
        const bMgmt = document.createElement('strong');
        bMgmt.textContent = 'Silviculture: ';
        lineMgmt.appendChild(bMgmt);
        lineMgmt.appendChild(document.createTextNode(prof.management));
        body.appendChild(lineMgmt);
      }

      if (overstory) {
        const lineOver = document.createElement('div');
        const bOver = document.createElement('strong');
        bOver.textContent = 'Late-Successional / Climax Overstory: ';
        lineOver.appendChild(bOver);
        lineOver.appendChild(document.createTextNode(overstory));
        body.appendChild(lineOver);
      }

      det.appendChild(body);
      tdType.appendChild(det);
    }
    tr.appendChild(tdType);

    const tdGroup = document.createElement('td');
    tdGroup.setAttribute('data-label', 'Group');
    tdGroup.innerHTML = `<span class="ht-group-badge ${GROUP_COLORS[ht.group]}">Grp ${ht.group}</span><br><span class="ht-cell-sub"></span>`;
    tdGroup.querySelector('.ht-cell-sub').textContent = ht.groupDesc;
    tr.appendChild(tdGroup);

    const tdReg = document.createElement('td');
    tdReg.setAttribute('data-label', 'Regions');
    tdReg.className = 'ht-cell-regions';
    tdReg.innerHTML = formatRegions(ht.regions);
    tr.appendChild(tdReg);

    const tdScore = document.createElement('td');
    tdScore.setAttribute('data-label', 'Match score');
    tdScore.innerHTML = `<span class="ht-score ${s.pct >= 50 ? 'is-high' : 'is-low'}">${s.pct}%</span> <span class="ht-cell-sub">(${s.matches.length}/${s.total} species)</span><br><progress class="ht-progress" max="100" value="${s.pct}"></progress>`;
    tr.appendChild(tdScore);

    const tdDiag = document.createElement('td');
    tdDiag.setAttribute('data-label', 'Key associated species');
    tdDiag.className = 'ht-cell-diag';
    if (s.matches.length > 0) {
      const matchedDiv = document.createElement('div');
      s.matches.forEach((m, idx) => {
        if (idx > 0) matchedDiv.appendChild(document.createTextNode(', '));
        const item = document.createElement('span');
        item.textContent = formatSpeciesName(m.ds);
        if (m.cov > 0) {
          const badge = document.createElement('span');
          badge.className = 'ht-cov-badge';
          badge.textContent = '[' + m.cov + ']';
          item.appendChild(badge);
        }
        matchedDiv.appendChild(item);
      });
      tdDiag.appendChild(matchedDiv);
    } else {
      const noneEm = document.createElement('em');
      noneEm.className = 'ht-cell-none';
      noneEm.textContent = 'none';
      tdDiag.appendChild(noneEm);
    }
    if (s.missing && s.missing.length > 0) {
      const missDiv = document.createElement('div');
      missDiv.className = 'ht-cell-missing';
      const shownMissing = s.missing.slice(0, 5).map(toCommonName);
      const extra = s.missing.length > 5 ? ` (+${s.missing.length - 5} more)` : '';
      missDiv.textContent = 'Look for: ' + shownMissing.join(', ') + extra;
      tdDiag.appendChild(missDiv);
    }
    tr.appendChild(tdDiag);

    tbody.appendChild(tr);
  });

  syncPrintSelectedRow();
  if (resultsEl) resultsEl.classList.remove('is-hidden');
}

function updateCounter(){
  const n = document.querySelectorAll('input[name="species"]:checked').length;
  const el = document.getElementById('ht-checked-count');
  if (el) {
    el.textContent = n === 0
      ? 'Check species above, then click Identify.'
      : `${n} species checked. Click Identify Habitat Type to analyze.`;
  }
}

function updateRegionInfo(){
  const sel = document.getElementById('ht-region-select').value;
  const info = document.getElementById('ht-region-info');
  if (!info) return;
  if (sel === '' || sel === '0') {
    info.textContent = '';
    return;
  }
  const key = (sel === 'door' || sel === 'B') ? sel : parseInt(sel, 10);
  info.textContent = ACTIVE_REGION_INFO[key] || '';
}

function populateRegions(){
  const sel = document.getElementById('ht-region-select');
  const opts = REGION_OPTIONS[ACTIVE_PROVINCE] || [];
  sel.innerHTML = opts.map(o => `<option value="${o.v}">${o.t}</option>`).join('');
  sel.value = '0';
  const info = document.getElementById('ht-region-info');
  if (info) info.textContent = '';
}

function setProvince(prov){
  if (prov !== 'north' && prov !== 'south') return;
  ACTIVE_PROVINCE = prov;
  const provSel = document.getElementById('ht-province-select');
  if (provSel) provSel.value = prov;
  if (ACTIVE_PROVINCE === 'south') {
    ACTIVE_TYPES = HABITAT_TYPES_SOUTH;
    ACTIVE_REGION_INFO = REGION_INFO_SOUTH;
    document.getElementById('ht-guide-cite').textContent = 'Kotar \u0026 Burger 1996 \u2014 Central \u0026 Southern Wisconsin';
  } else {
    ACTIVE_TYPES = HABITAT_TYPES;
    ACTIVE_REGION_INFO = REGION_INFO;
    document.getElementById('ht-guide-cite').textContent = 'Kotar et al. 2002 \u2014 Northern Wisconsin';
  }
  populateRegions();
}

function hideResults(){
  const resultsEl = document.getElementById('ht-results');
  if (resultsEl) resultsEl.classList.add('is-hidden');
}

function syncHTRegionFromForm(preferredHtKey){
  const topRegion = document.getElementById('region');
  const topNum = document.getElementById('region-number');
  const htRegion = document.getElementById('ht-region-select');
  if (!htRegion) return;
  const num = topNum && topNum.value ? parseInt(topNum.value, 10) : NaN;
  if (!isNaN(num) && num >= 1 && num <= 5) {
    if (ACTIVE_PROVINCE !== 'north') setProvince('north');
    htRegion.value = (preferredHtKey === 'door') ? 'door' : String(num);
  } else if (!isNaN(num) && num >= 6 && num <= 11) {
    if (ACTIVE_PROVINCE !== 'south') setProvince('south');
    htRegion.value = (preferredHtKey === 'B') ? 'B' : String(num);
  } else {
    if (topRegion && topRegion.value === 'central-southern') {
      if (ACTIVE_PROVINCE !== 'south') setProvince('south');
    } else if (topRegion && topRegion.value === 'northern') {
      if (ACTIVE_PROVINCE !== 'north') setProvince('north');
    }
    htRegion.value = '0';
  }
  updateRegionInfo();
  hideResults();
  updateCounter();
}
window.syncHTRegionFromForm = syncHTRegionFromForm;
window.updateHTCounter = updateCounter;
window.findWisconsinCounty = findWisconsinCounty;
window.resolveCountyKotar = resolveCountyKotar;

window.getKotarSummaryForState = function(draftStateOrNull, fallbackState){
  const resultsEl = document.getElementById('ht-results');
  const resultsVisible = !draftStateOrNull && resultsEl && !resultsEl.classList.contains('is-hidden') && LAST_SCORES.length > 0 && LAST_SCORES[0].pct > 0;
  const st = draftStateOrNull || fallbackState || {};
  const meta = st.meta || {};
  const enteredCode = (meta['habitat-type'] || '').trim().toLowerCase();

  let prov = ACTIVE_PROVINCE;
  let selReg = document.getElementById('ht-region-select') ? document.getElementById('ht-region-select').value : '0';
  let dataset = ACTIVE_TYPES;

  if (draftStateOrNull) {
    const countyName = meta['county'] || '';
    const regNum = meta['region-number'] ? parseInt(meta['region-number'], 10) : NaN;
    if (countyName && WI_COUNTY_KOTAR[countyName]) {
      const ci = resolveCountyKotar(countyName, null, null);
      prov = ci.province;
      selReg = ci.htKey;
    } else if (!isNaN(regNum) && regNum >= 6 && regNum <= 11) {
      prov = 'south';
      selReg = String(regNum);
    } else if (!isNaN(regNum) && regNum >= 1 && regNum <= 5) {
      prov = 'north';
      selReg = String(regNum);
    } else if (meta['region'] === 'central-southern') {
      prov = 'south';
      selReg = '0';
    } else {
      prov = 'north';
      selReg = '0';
    }
    dataset = prov === 'south' ? HABITAT_TYPES_SOUTH : HABITAT_TYPES;
  }

  let chosenScore = null;
  if (resultsVisible) {
    if (enteredCode) {
      chosenScore = LAST_SCORES.find(s => s.ht.code.toLowerCase() === enteredCode) || null;
    }
    if (!chosenScore) chosenScore = LAST_SCORES[0];
  } else {
    const spMap = Object.assign({}, st.species || {});
    if (spMap['sp-ribes-spp-shrub']) {
      const leg = spMap['sp-ribes-spp-shrub'];
      const cur = spMap['sp-ribes-spp'] || { checked: false, coverage: '' };
      spMap['sp-ribes-spp'] = { checked: !!(cur.checked || leg.checked), coverage: cur.coverage || leg.coverage || '' };
    }
    const customMap = st.custom || {};
    const checkedN = [];
    Object.entries(spMap).forEach(([cbId, data]) => {
      if (!data || !data.checked) return;
      let val = '';
      const el = document.getElementById(cbId);
      if (el) val = el.value;
      if (!val || val.startsWith('custom-') || cbId.includes('-custom-')) {
        const suffix = cbId.replace(/^sp-/, '');
        val = (customMap['sn-' + suffix] || '').trim() || val;
      }
      if (val && !val.startsWith('custom-')) {
        checkedN.push({ n: norm(val), cov: data.coverage ? parseInt(data.coverage, 10) : 0 });
      }
    });

    if (enteredCode) {
      const allSets = prov === 'south'
        ? HABITAT_TYPES_SOUTH.concat(HABITAT_TYPES)
        : HABITAT_TYPES.concat(HABITAT_TYPES_SOUTH);
      const foundHt = allSets.find(h => h.code.toLowerCase() === enteredCode);
      if (foundHt) {
        const sc = scoreHT(foundHt, checkedN);
        chosenScore = { ht: foundHt, ...sc };
        if (HABITAT_TYPES_SOUTH.includes(foundHt) && !HABITAT_TYPES.includes(foundHt)) prov = 'south';
        else if (HABITAT_TYPES.includes(foundHt) && !HABITAT_TYPES_SOUTH.includes(foundHt)) prov = 'north';
      }
    }
    if (!chosenScore && checkedN.length > 0) {
      const filtered = dataset.filter(ht => {
        if (selReg === '0') return true;
        if (selReg === 'door') return ht.regions.includes('door');
        if (selReg === 'B') return ht.regions.includes('B');
        const n = parseInt(selReg, 10);
        return ht.regions.includes(n) || (prov === 'north' && ht.regions.includes('door'));
      });
      const scores = filtered.map(ht => ({ ht, ...scoreHT(ht, checkedN) }))
        .sort((a, b) => b.pct - a.pct || (b.matches.length / b.total) - (a.matches.length / a.total) || b.covSum - a.covSum || b.matches.length - a.matches.length);
      if (scores.length > 0 && scores[0].pct > 0) chosenScore = scores[0];
    }
  }

  if (!chosenScore) return null;
  const ht = chosenScore.ht;
  const prof = (GROUP_PROFILES[prov] || {})[ht.group] || null;
  return {
    code: ht.code,
    commonName: ht.commonName,
    fullName: ht.fullName,
    group: ht.group,
    groupDesc: ht.groupDesc,
    pct: chosenScore.pct,
    matchCount: chosenScore.matches.length,
    totalCount: chosenScore.total,
    matchedCommonNames: chosenScore.matches.map(m => toCommonName(m.ds) + (m.cov > 0 ? ' [' + m.cov + ']' : '')),
    moistureNutrient: prof ? prof.moistureNutrient : ht.groupDesc,
    soil: prof ? prof.soil : '',
    management: prof ? prof.management : '',
    overstory: deriveOverstory(ht.fullName)
  };
};

document.getElementById('ht-province-select').addEventListener('change', function(){
  setProvince(this.value);
  hideResults();
  updateCounter();
});

document.getElementById('ht-region-select').addEventListener('change', function(){
  updateRegionInfo();
  hideResults();
});

const topRegionEl = document.getElementById('region');
if (topRegionEl) topRegionEl.addEventListener('change', () => syncHTRegionFromForm());
const topNumEl = document.getElementById('region-number');
if (topNumEl) topNumEl.addEventListener('change', () => syncHTRegionFromForm());

const namesToggleBtn = document.getElementById('ht-names-toggle');
if (namesToggleBtn) {
  namesToggleBtn.addEventListener('click', function(){
    NAME_MODE = NAME_MODE === 'common' ? 'scientific' : 'common';
    const isSci = NAME_MODE === 'scientific';
    this.textContent = isSci ? 'Names: Scientific' : 'Names: Common';
    this.setAttribute('aria-pressed', String(isSci));
    const resultsEl = document.getElementById('ht-results');
    if (resultsEl && !resultsEl.classList.contains('is-hidden') && LAST_SCORES.length > 0) {
      renderResults(LAST_SCORES, LAST_REGION);
    }
  });
}

populateRegions();
syncHTRegionFromForm();

document.getElementById('ht-identify-btn').addEventListener('click', function(){
  const checked = getCheckedSpecies();
  if (checked.length === 0) {
    alert('Please check at least one species before identifying.');
    return;
  }
  const selectedRegion = document.getElementById('ht-region-select').value;
  const checkedN = checked.map(c => ({ n: norm(c.value), cov: c.cov }));

  const filtered = ACTIVE_TYPES.filter(ht => regionMatches(ht, selectedRegion));
  let scores = filtered.map(ht => {
    const s = scoreHT(ht, checkedN);
    return { ht, ...s };
  });

  const seen = {};
  scores = scores.filter(s => {
    if (seen[s.ht.code] === undefined || s.pct > seen[s.ht.code]) {
      seen[s.ht.code] = s.pct;
      return true;
    }
    return false;
  });

  scores.sort((a, b) =>
    b.pct - a.pct ||
    (b.matches.length / b.total) - (a.matches.length / a.total) ||
    b.covSum - a.covSum ||
    b.matches.length - a.matches.length
  );
  LAST_SCORES = scores;
  LAST_REGION = selectedRegion;
  renderResults(scores, selectedRegion);
  document.getElementById('ht-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

const topHtInput = document.getElementById('habitat-type');
if (topHtInput) topHtInput.addEventListener('input', syncPrintSelectedRow);

let _printDetPrev = null;
let _printAccPrev = [];
window.addEventListener('beforeprint', function(){
  syncPrintSelectedRow();
  const selDet = document.querySelector('#ht-tbody tr.ht-print-selected .ht-mgmt-notes');
  if (selDet) {
    _printDetPrev = { det: selDet, wasOpen: selDet.open };
    selDet.open = true;
  }

  const notesEl = document.getElementById('site-notes');
  const notesGroup = document.getElementById('site-notes-group');
  if (notesGroup) {
    notesGroup.classList.toggle('is-empty-note', !(notesEl && notesEl.value.trim()));
  }

  document.querySelectorAll('.species-table tbody tr').forEach(tr => {
    const cb = tr.querySelector('input[type="checkbox"]');
    if (cb) tr.classList.toggle('print-unchecked-row', !cb.checked);
    if (tr.dataset.custom === 'true') {
      const cn = tr.querySelector('input[id^="cn-"]');
      const sn = tr.querySelector('input[id^="sn-"]');
      const emptyCustom = !(cb && cb.checked) && !(cn && cn.value.trim()) && !(sn && sn.value.trim());
      tr.classList.toggle('custom-row-empty', emptyCustom);
    }
  });

  const isCompact = document.body.classList.contains('print-compact');
  _printAccPrev = [];
  document.querySelectorAll('details.section-accordion').forEach(det => {
    _printAccPrev.push({ det, wasOpen: det.open });
    const checkedCount = det.querySelectorAll('.species-table input[type="checkbox"]:checked').length;
    det.classList.toggle('print-empty-section', checkedCount === 0);
    if (isCompact && checkedCount > 0) {
      det.open = true;
    }
  });
});

window.addEventListener('afterprint', function(){
  if (_printDetPrev) {
    _printDetPrev.det.open = _printDetPrev.wasOpen;
    _printDetPrev = null;
  }
  _printAccPrev.forEach(item => {
    item.det.open = item.wasOpen;
    item.det.classList.remove('print-empty-section');
  });
  _printAccPrev = [];
  document.querySelectorAll('.print-unchecked-row, .custom-row-empty').forEach(el => {
    el.classList.remove('print-unchecked-row', 'custom-row-empty');
  });
  const notesGroup = document.getElementById('site-notes-group');
  if (notesGroup) notesGroup.classList.remove('is-empty-note');
});

document.querySelectorAll('input[name="species"]').forEach(cb => {
  cb.addEventListener('change', updateCounter);
});
})();

// Mobile sort buttons & dynamic section counts
(function(){
  document.querySelectorAll('.mobile-sort-btn').forEach(function(btn){
    btn.addEventListener('click', function(){
      const sortBtn = document.querySelector('#' + this.dataset.table + ' th.sortable[data-col="' + this.dataset.col + '"] .th-sort-btn');
      if (!sortBtn) return;
      sortBtn.click();
      const th = sortBtn.closest('th.sortable');
      const grp = this.closest('.mobile-sort');
      grp.querySelectorAll('.mobile-sort-btn').forEach(function(b){
        b.setAttribute('aria-pressed', 'false');
        b.removeAttribute('data-dir');
      });
      this.setAttribute('aria-pressed', 'true');
      if (th.classList.contains('asc')) this.setAttribute('data-dir', 'asc');
      else if (th.classList.contains('desc')) this.setAttribute('data-dir', 'desc');
    });
  });

  document.querySelectorAll('details.section-accordion').forEach(function(d){
    const span = d.querySelector('.section-count');
    if (!span) return;
    const n = d.querySelectorAll('.species-table tbody tr[data-common]').length;
    span.textContent = n + ' species';
  });
})();
