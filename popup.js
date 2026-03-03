// ============================================================
// State
// ============================================================
/** @type {{file: File, canvas: HTMLCanvasElement, name: string, ext: string}[]} */
let fileEntries = [];

// Resize state
let resizeOn    = false;
let aspectLock  = true;
let origRatio   = 1;  // W / H of the current single image

// ============================================================
// DOM References
// ============================================================
const dropZone      = document.getElementById('dropZone');
const fileInput     = document.getElementById('fileInput');
const dropFilename  = document.getElementById('dropFilename');
const fromGroup     = document.getElementById('fromGroup');
const swapBtn       = document.getElementById('swapBtn');
const fromFormat    = document.getElementById('fromFormat');
const toFormat      = document.getElementById('toFormat');
const icoOptions    = document.getElementById('icoOptions');
const qualityOpts   = document.getElementById('qualityOptions');
const qualityTitle  = document.getElementById('qualityTitle');
const jpgQuality    = document.getElementById('jpgQuality');
const qualityValue  = document.getElementById('qualityValue');
const resizePanel   = document.getElementById('resizePanel');
const resizeEnabled = document.getElementById('resizeEnabled');
const switchText    = document.getElementById('switchText');
const resizeBody    = document.getElementById('resizeBody');
const resizeW       = document.getElementById('resizeW');
const resizeH       = document.getElementById('resizeH');
const lockAspect    = document.getElementById('lockAspect');
const fileListEl    = document.getElementById('fileList');
const fileListItems = document.getElementById('fileListItems');
const fileCountEl   = document.getElementById('fileCount');
const clearAllBtn   = document.getElementById('clearAllBtn');
const previewRow    = document.getElementById('previewRow');
const inputPreview  = document.getElementById('inputPreview');
const inputInfo     = document.getElementById('inputInfo');
const outputCanvas  = document.getElementById('outputPreview');
const outputInfo    = document.getElementById('outputInfo');
const convertBtn    = document.getElementById('convertBtn');
const statusEl      = document.getElementById('status');

const FORMAT_MAP   = { png:'png', jpg:'jpg', jpeg:'jpg', ico:'ico', svg:'svg', webp:'webp' };
const FORMAT_CYCLE = ['png', 'ico', 'svg', 'jpg', 'webp'];
const FORMAT_COLORS = { png:'#22c55e', ico:'#6366f1', svg:'#f59e0b', jpg:'#3b82f6', webp:'#10b981' };

// ============================================================
// Init
// ============================================================
function init() {
  // Drop zone
  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('dragover',  (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault(); dropZone.classList.remove('dragover');
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
  });
  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleFiles(e.target.files);
    e.target.value = '';
  });

  // Format selectors
  fromFormat.addEventListener('change', onFormatChange);
  toFormat.addEventListener('change', onFormatChange);
  swapBtn.addEventListener('click', () => {
    const a = fromFormat.value, b = toFormat.value;
    fromFormat.value = b; toFormat.value = a;
    onFormatChange();
  });

  // Quality slider
  jpgQuality.addEventListener('input', () => {
    qualityValue.textContent = jpgQuality.value + '%';
    if (fileEntries.length === 1) updateOutputPreview();
  });

  // ICO size checkboxes
  document.querySelectorAll('#icoSizes input').forEach(cb => {
    cb.addEventListener('change', () => {
      if (!document.querySelectorAll('#icoSizes input:checked').length) cb.checked = true;
      if (fileEntries.length === 1) updateOutputPreview();
    });
  });

  // ── Resize panel ───────────────────────────────────────────
  resizeEnabled.addEventListener('change', () => {
    resizeOn = resizeEnabled.checked;
    switchText.textContent = resizeOn ? '켜짐' : '꺼짐';
    resizeBody.classList.toggle('active', resizeOn);
    if (resizeOn && fileEntries.length === 1) {
      const { canvas } = fileEntries[0];
      resizeW.value = canvas.width;
      resizeH.value = canvas.height;
      origRatio = canvas.width / canvas.height;
    }
    if (fileEntries.length === 1) updateOutputPreview();
  });

  resizeW.addEventListener('input', () => {
    if (aspectLock) {
      const w = parseInt(resizeW.value);
      if (w && origRatio) resizeH.value = Math.round(w / origRatio);
    }
    if (fileEntries.length === 1) updateOutputPreview();
  });

  resizeH.addEventListener('input', () => {
    if (aspectLock) {
      const h = parseInt(resizeH.value);
      if (h && origRatio) resizeW.value = Math.round(h * origRatio);
    }
    if (fileEntries.length === 1) updateOutputPreview();
  });

  lockAspect.addEventListener('click', () => {
    aspectLock = !aspectLock;
    lockAspect.classList.toggle('unlocked', !aspectLock);
    if (aspectLock && fileEntries.length) {
      origRatio = fileEntries[0].canvas.width / fileEntries[0].canvas.height;
    }
  });

  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!fileEntries.length) return;
      const scale = parseFloat(btn.dataset.scale);
      const src   = fileEntries[0].canvas;
      resizeW.value = Math.round(src.width  * scale);
      resizeH.value = Math.round(src.height * scale);
      origRatio = src.width / src.height;
      if (fileEntries.length === 1) updateOutputPreview();
    });
  });

  // PNG 크기별 ZIP
  document.getElementById('pngZipBtn').addEventListener('click', exportPngZip);

  // Clear all
  clearAllBtn.addEventListener('click', () => { fileEntries = []; updateUI(); });

  // Convert
  convertBtn.addEventListener('click', doConvert);

  onFormatChange();
}

// ============================================================
// Format Change
// ============================================================
function onFormatChange() {
  const to = toFormat.value;

  icoOptions.classList.toggle('visible', to === 'ico');

  const showQuality = (to === 'jpg' || to === 'webp');
  qualityOpts.classList.toggle('visible', showQuality);
  if (showQuality) qualityTitle.textContent = to === 'webp' ? 'WebP 품질' : 'JPG 품질';

  if (fileEntries.length === 1) updateOutputPreview();
}

// ============================================================
// Handle Files
// ============================================================
async function handleFiles(fileList) {
  const valid = Array.from(fileList).filter(f => f.name.split('.').pop().toLowerCase() in FORMAT_MAP);
  if (!valid.length) { setStatus('지원되지 않는 파일 형식입니다', 'error'); return; }

  setStatus(`${valid.length}개 파일 불러오는 중...`, 'loading');
  convertBtn.disabled = true;

  for (const file of valid) {
    const ext  = file.name.split('.').pop().toLowerCase();
    const name = file.name.replace(/\.[^/.]+$/, '') || 'image';
    try {
      const canvas = await fileToCanvas(file);
      fileEntries.push({ file, canvas, name, ext: FORMAT_MAP[ext] });
    } catch (err) { console.error('Load failed:', file.name, err); }
  }

  updateUI();
}

// ============================================================
// Update UI
// ============================================================
function updateUI() {
  if (!fileEntries.length) {
    fileListEl.classList.remove('visible');
    previewRow.classList.remove('visible');
    resizePanel.classList.remove('visible');
    dropZone.classList.remove('has-file');
    dropFilename.textContent = '';
    fromGroup.style.display  = '';
    swapBtn.style.display    = '';
    convertBtn.disabled      = true;
    convertBtn.textContent   = 'Convert & Download';
    setStatus('파일을 선택하면 변환할 수 있습니다');
    return;
  }

  renderFileList();
  fileListEl.classList.add('visible');
  dropZone.classList.add('has-file');

  if (fileEntries.length === 1) {
    // ── Single mode ──────────────────────────────────────────
    const e = fileEntries[0];
    dropFilename.textContent = e.file.name;

    fromFormat.value = e.ext;
    if (toFormat.value === e.ext) toFormat.value = FORMAT_CYCLE.find(f => f !== e.ext);

    inputPreview.src = e.canvas.toDataURL('image/png');
    inputInfo.textContent = `${e.canvas.width} × ${e.canvas.height} px`;
    previewRow.classList.add('visible');

    // Resize panel (single mode only)
    resizePanel.classList.add('visible');
    origRatio = e.canvas.width / e.canvas.height;
    if (!resizeOn) { resizeW.value = e.canvas.width; resizeH.value = e.canvas.height; }

    fromGroup.style.display = '';
    swapBtn.style.display   = '';
    convertBtn.textContent  = 'Convert & Download';

    updateOutputPreview();
    setStatus('변환 준비 완료', 'success');
  } else {
    // ── Batch mode ───────────────────────────────────────────
    dropFilename.textContent = `${fileEntries.length}개 파일 선택됨`;
    previewRow.classList.remove('visible');
    resizePanel.classList.remove('visible');   // resizer n/a for batch
    fromGroup.style.display  = 'none';
    swapBtn.style.display    = 'none';
    convertBtn.textContent   = `Convert All & Download ZIP (${fileEntries.length}개)`;
    setStatus(`${fileEntries.length}개 파일 준비 완료`, 'success');
  }

  convertBtn.disabled = false;
  onFormatChange();
}

// ============================================================
// Render File List
// ============================================================
function renderFileList() {
  fileCountEl.textContent  = `${fileEntries.length}개 파일`;
  fileListItems.innerHTML  = '';

  fileEntries.forEach((entry, idx) => {
    const color = FORMAT_COLORS[entry.ext] || '#94a3b8';
    const item  = document.createElement('div');
    item.className = 'file-item';
    item.innerHTML = `
      <div class="file-item__badge" style="background:${color}20;color:${color};border-color:${color}40">
        ${entry.ext.toUpperCase()}
      </div>
      <div class="file-item__info">
        <div class="file-item__name" title="${escHtml(entry.file.name)}">${escHtml(entry.file.name)}</div>
        <div class="file-item__meta">${entry.canvas.width} × ${entry.canvas.height} px · ${fmtBytes(entry.file.size)}</div>
      </div>
      <button class="file-item__remove" data-idx="${idx}" title="제거">×</button>
    `;
    fileListItems.appendChild(item);
  });

  fileListItems.querySelectorAll('.file-item__remove').forEach(btn => {
    btn.addEventListener('click', () => { fileEntries.splice(parseInt(btn.dataset.idx), 1); updateUI(); });
  });
}

// ============================================================
// File → Canvas
// ============================================================
async function fileToCanvas(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'ico')  return icoToCanvas(file);
  if (ext === 'svg')  return svgToCanvas(file);
  return rasterToCanvas(file);   // png, jpg, jpeg, webp — all via <img>
}

function rasterToCanvas(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(url); resolve(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지 로드 실패')); };
    img.src = url;
  });
}

function svgToCanvas(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const svgText = e.target.result;
      const doc     = new DOMParser().parseFromString(svgText, 'image/svg+xml');
      const el      = doc.documentElement;
      let w = parseFloat(el.getAttribute('width'))  || 0;
      let h = parseFloat(el.getAttribute('height')) || 0;
      if (!w || !h) {
        const vb = el.getAttribute('viewBox');
        if (vb) { const p = vb.trim().split(/[\s,]+/); w = parseFloat(p[2]) || 512; h = parseFloat(p[3]) || 512; }
        else { w = 512; h = 512; }
      }
      const blob = new Blob([svgText], { type: 'image/svg+xml' });
      const url  = URL.createObjectURL(blob);
      const img  = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = Math.round(w); c.height = Math.round(h);
        const sctx = c.getContext('2d');
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); resolve(c);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVG 렌더링 실패')); };
      img.src = url;
    };
    reader.onerror = () => reject(new Error('파일 읽기 실패'));
    reader.readAsText(file);
  });
}

function icoToCanvas(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const buf  = e.target.result;
        const view = new DataView(buf);
        if (view.getUint16(0, true) !== 0 || view.getUint16(2, true) !== 1)
          throw new Error('유효하지 않은 ICO 파일');
        const count = view.getUint16(4, true);
        let best = null, bestArea = 0;
        for (let i = 0; i < count; i++) {
          const b  = 6 + i * 16;
          const w  = view.getUint8(b) || 256, h = view.getUint8(b + 1) || 256;
          if (w * h > bestArea) { bestArea = w * h; best = { w, h, size: view.getUint32(b + 8, true), offset: view.getUint32(b + 12, true) }; }
        }
        if (!best) throw new Error('ICO에서 이미지를 찾을 수 없습니다');
        const imgBytes = new Uint8Array(buf, best.offset, best.size);
        const isPNG = imgBytes[0] === 0x89 && imgBytes[1] === 0x50 && imgBytes[2] === 0x4E && imgBytes[3] === 0x47;
        if (isPNG) {
          const blob = new Blob([imgBytes], { type: 'image/png' });
          const url  = URL.createObjectURL(blob);
          const img  = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth; c.height = img.naturalHeight;
            c.getContext('2d').drawImage(img, 0, 0);
            URL.revokeObjectURL(url); resolve(c);
          };
          img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ICO 내 PNG 로드 실패')); };
          img.src = url;
        } else { resolve(decodeDIB(imgBytes, best.w, best.h)); }
      } catch (err) { reject(err); }
    };
    reader.onerror = () => reject(new Error('ICO 파일 읽기 실패'));
    reader.readAsArrayBuffer(file);
  });
}

function decodeDIB(data, icoW, icoH) {
  const view   = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const pixOff = view.getUint32(0, true);
  const width  = Math.abs(view.getInt32(4, true));
  const biH    = view.getInt32(8, true);
  const height = Math.abs(biH) / 2;
  const bits   = view.getUint16(14, true);
  const topDn  = biH < 0;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const d   = img.data;
  if (bits === 32) {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const sr = topDn ? y : height-1-y, s = pixOff+(sr*width+x)*4, t = (y*width+x)*4;
      d[t]=view.getUint8(s+2); d[t+1]=view.getUint8(s+1); d[t+2]=view.getUint8(s); d[t+3]=view.getUint8(s+3);
    }
  } else if (bits === 24) {
    const rs = Math.ceil(width*3/4)*4;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const sr = topDn ? y : height-1-y, s = pixOff+sr*rs+x*3, t = (y*width+x)*4;
      d[t]=view.getUint8(s+2); d[t+1]=view.getUint8(s+1); d[t+2]=view.getUint8(s); d[t+3]=255;
    }
    const ao = pixOff+Math.ceil(width*3/4)*4*height, ar = Math.ceil(width/32)*4;
    for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
      const sr = topDn?y:height-1-y;
      if (view.getUint8(ao+sr*ar+Math.floor(x/8))&(0x80>>(x%8))) d[(y*width+x)*4+3]=0;
    }
  } else { ctx.fillStyle='#888'; ctx.fillRect(0,0,width,height); return canvas; }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ============================================================
// High-Quality Downscale (step-by-step halving)
// ============================================================
/**
 * Resize canvas with high quality using step-by-step halving.
 * Canvas bilinear scaling blurs when shrinking more than 2×.
 * Halving repeatedly then final-step gives near-Lanczos quality.
 */
function downscaleHQ(src, targetW, targetH) {
  let cur = src;
  let cw  = src.width;
  let ch  = src.height;

  // Step down by halves until within 2× of target
  while (cw > targetW * 2 || ch > targetH * 2) {
    const nextW = Math.max(Math.ceil(cw  / 2), targetW);
    const nextH = Math.max(Math.ceil(ch  / 2), targetH);
    const step  = document.createElement('canvas');
    step.width  = nextW;
    step.height = nextH;
    const ctx = step.getContext('2d');
    ctx.imageSmoothingEnabled  = true;
    ctx.imageSmoothingQuality  = 'high';
    ctx.drawImage(cur, 0, 0, nextW, nextH);
    cur = step; cw = nextW; ch = nextH;
  }

  // Final step to exact target
  if (cw === targetW && ch === targetH) return cur;
  const out = document.createElement('canvas');
  out.width  = targetW;
  out.height = targetH;
  const ctx  = out.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, 0, 0, targetW, targetH);
  return out;
}

// ============================================================
// Resize Helper
// ============================================================
function getResizedCanvas(canvas) {
  if (!resizeOn) return canvas;
  const w = parseInt(resizeW.value) || canvas.width;
  const h = parseInt(resizeH.value) || canvas.height;
  if (w === canvas.width && h === canvas.height) return canvas;
  return downscaleHQ(canvas, w, h);
}

// ============================================================
// Canvas → Formats
// ============================================================
function toPNGBlob(canvas) {
  return new Promise(r => canvas.toBlob(r, 'image/png'));
}

function toJPGBlob(canvas, quality) {
  return new Promise(r => {
    const flat = document.createElement('canvas');
    flat.width = canvas.width; flat.height = canvas.height;
    const ctx = flat.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, flat.width, flat.height);
    ctx.drawImage(canvas, 0, 0);
    flat.toBlob(r, 'image/jpeg', quality / 100);
  });
}

function toWebPBlob(canvas, quality) {
  return new Promise(r => canvas.toBlob(r, 'image/webp', quality / 100));
}

function toSVGBlob(canvas) {
  const dataURL = canvas.toDataURL('image/png');
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}">
  <image x="0" y="0" width="${canvas.width}" height="${canvas.height}" xlink:href="${dataURL}"/>
</svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}

function toICOBlob(canvas) {
  const sizes = Array.from(document.querySelectorAll('#icoSizes input:checked'))
    .map(cb => parseInt(cb.value)).sort((a, b) => a - b);

  const pngList = sizes.map(sz => {
    const c   = downscaleHQ(canvas, sz, sz);  // HQ step-down
    const raw = atob(c.toDataURL('image/png').split(',')[1]);
    const arr = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    return arr;
  });

  const n = pngList.length, DS = 6 + 16 * n;
  const total = DS + pngList.reduce((s, d) => s + d.length, 0);
  const buf = new ArrayBuffer(total), view = new DataView(buf), bytes = new Uint8Array(buf);

  view.setUint16(0, 0, true); view.setUint16(2, 1, true); view.setUint16(4, n, true);

  let off = DS;
  for (let i = 0; i < n; i++) {
    const b = 6 + i * 16, sz = sizes[i], png = pngList[i];
    view.setUint8(b, sz >= 256 ? 0 : sz); view.setUint8(b+1, sz >= 256 ? 0 : sz);
    view.setUint8(b+2, 0); view.setUint8(b+3, 0);
    view.setUint16(b+4, 1, true); view.setUint16(b+6, 32, true);
    view.setUint32(b+8, png.length, true); view.setUint32(b+12, off, true);
    bytes.set(png, off); off += png.length;
  }
  return new Blob([buf], { type: 'image/x-icon' });
}

async function convertCanvas(canvas, to) {
  const c = getResizedCanvas(canvas);   // apply resize if enabled
  const q = parseInt(jpgQuality.value);
  switch (to) {
    case 'png':  return { blob: await toPNGBlob(c),      ext: 'png'  };
    case 'jpg':  return { blob: await toJPGBlob(c, q),   ext: 'jpg'  };
    case 'webp': return { blob: await toWebPBlob(c, q),  ext: 'webp' };
    case 'svg':  return { blob: toSVGBlob(c),            ext: 'svg'  };
    case 'ico':  return { blob: toICOBlob(c),            ext: 'ico'  };
    default: throw new Error('알 수 없는 포맷: ' + to);
  }
}

// ============================================================
// Output Preview (single mode)
// ============================================================
function updateOutputPreview() {
  if (!fileEntries.length) return;
  const src = getResizedCanvas(fileEntries[0].canvas);
  const to  = toFormat.value;
  const ctx = outputCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (to === 'ico') {
    const sizes = Array.from(document.querySelectorAll('#icoSizes input:checked')).map(cb => parseInt(cb.value));
    const max   = Math.max(...sizes);
    outputCanvas.width = max; outputCanvas.height = max;
    ctx.drawImage(src, 0, 0, max, max);
    outputInfo.textContent = `ICO · 포함 크기: ${sizes.join(', ')} px`;
  } else if (to === 'jpg') {
    outputCanvas.width = src.width; outputCanvas.height = src.height;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, src.width, src.height);
    ctx.drawImage(src, 0, 0);
    outputInfo.textContent = `${src.width} × ${src.height} px · JPG ${jpgQuality.value}%`;
  } else {
    outputCanvas.width = src.width; outputCanvas.height = src.height;
    ctx.drawImage(src, 0, 0);
    const label = to === 'webp' ? `WebP ${jpgQuality.value}%` : to.toUpperCase();
    outputInfo.textContent = `${src.width} × ${src.height} px · ${label}`;
  }
}

// ============================================================
// PNG 크기별 ZIP 내보내기 (ICO 패널 보조 버튼)
// ============================================================
async function exportPngZip() {
  if (!fileEntries.length) { setStatus('먼저 이미지를 불러오세요', 'error'); return; }

  const sizes = Array.from(document.querySelectorAll('#icoSizes input:checked'))
    .map(cb => parseInt(cb.value)).sort((a, b) => a - b);

  const src  = getResizedCanvas(fileEntries[0].canvas);
  const base = fileEntries[0].name;

  setStatus(`PNG ${sizes.length}개 크기 생성 중...`, 'loading');

  const zipEntries = [];
  for (const sz of sizes) {
    const c    = downscaleHQ(src, sz, sz);
    const blob = await toPNGBlob(c);
    const data = new Uint8Array(await blob.arrayBuffer());
    zipEntries.push({ filename: `${base}-${sz}x${sz}.png`, data });
  }

  downloadBlob(buildZIP(zipEntries), `${base}_icons.zip`);
  setStatus(`PNG ${sizes.length}개 크기 ZIP 다운로드 완료!`, 'success');
}

// ============================================================
// Convert & Download
// ============================================================
async function doConvert() {
  if (!fileEntries.length) return;
  convertBtn.disabled = true;
  try {
    if (fileEntries.length === 1) await convertSingle();
    else                          await convertBatch();
  } finally { convertBtn.disabled = false; }
}

async function convertSingle() {
  setStatus('변환 중...', 'loading');
  try {
    const { blob, ext } = await convertCanvas(fileEntries[0].canvas, toFormat.value);
    downloadBlob(blob, `${fileEntries[0].name}.${ext}`);
    setStatus(`${ext.toUpperCase()} 변환 완료!`, 'success');
  } catch (err) { setStatus('변환 실패: ' + err.message, 'error'); }
}

async function convertBatch() {
  const to    = toFormat.value;
  const total = fileEntries.length;
  const zip   = [];

  for (let i = 0; i < total; i++) {
    setStatus(`변환 중... (${i + 1} / ${total})`, 'loading');
    try {
      const { blob, ext } = await convertCanvas(fileEntries[i].canvas, to);
      zip.push({ filename: `${fileEntries[i].name}.${ext}`, data: new Uint8Array(await blob.arrayBuffer()) });
    } catch (err) { console.error('Batch error:', fileEntries[i].file.name, err); }
  }

  if (!zip.length) { setStatus('변환 가능한 파일이 없습니다', 'error'); return; }
  setStatus('ZIP 생성 중...', 'loading');
  downloadBlob(buildZIP(zip), `converted_${Date.now()}.zip`);
  setStatus(`${zip.length}개 파일 ZIP 다운로드 완료!`, 'success');
}

// ============================================================
// ZIP Builder (stored, no compression)
// ============================================================
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c;
  }
  return t;
})();

function crc32(data) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function dosDateTime() {
  const d = new Date();
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  };
}

function buildZIP(entries) {
  const enc  = new TextEncoder();
  const dt   = dosDateTime();
  const lp   = [], cp = [], offsets = [];
  let lOff   = 0;

  for (const e of entries) {
    const name = enc.encode(e.filename);
    const crc  = crc32(e.data);
    const sz   = e.data.length;

    const lhBuf = new ArrayBuffer(30 + name.length), lh = new DataView(lhBuf);
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true);
    lh.setUint16(6, 0, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dt.time, true); lh.setUint16(12, dt.date, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true);
    lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    new Uint8Array(lhBuf).set(name, 30);
    offsets.push(lOff); lp.push(new Uint8Array(lhBuf), e.data); lOff += 30 + name.length + sz;

    const cdBuf = new ArrayBuffer(46 + name.length), cd = new DataView(cdBuf);
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true);
    cd.setUint16(8, 0, true); cd.setUint16(10, 0, true);
    cd.setUint16(12, dt.time, true); cd.setUint16(14, dt.date, true);
    cd.setUint32(16, crc, true); cd.setUint32(20, sz, true); cd.setUint32(24, sz, true);
    cd.setUint16(28, name.length, true); cd.setUint16(30, 0, true); cd.setUint16(32, 0, true);
    cd.setUint16(34, 0, true); cd.setUint16(36, 0, true); cd.setUint32(38, 0, true);
    cd.setUint32(42, offsets[offsets.length - 1], true);
    new Uint8Array(cdBuf).set(name, 46); cp.push(new Uint8Array(cdBuf));
  }

  const cdOff  = lOff;
  const cdSize = cp.reduce((s, p) => s + p.length, 0);
  const eocd   = new ArrayBuffer(22); const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(4, 0, true); ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, cdOff, true); ev.setUint16(20, 0, true);

  const all = [...lp, ...cp, new Uint8Array(eocd)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of all) { out.set(p, pos); pos += p.length; }
  return new Blob([out], { type: 'application/zip' });
}

// ============================================================
// Utilities
// ============================================================
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a   = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function setStatus(msg, type = '') { statusEl.textContent = msg; statusEl.className = 'status ' + type; }
function escHtml(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function fmtBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024*1024) return (n/1024).toFixed(1) + ' KB';
  return (n/(1024*1024)).toFixed(1) + ' MB';
}

// ============================================================
// Start
// ============================================================
document.addEventListener('DOMContentLoaded', init);
