(() => {
  if (window.__fiverrMediaZipDownloader) return;

  const MEDIA_HOST = 'https://fiverr-res.cloudinary.com/';

  function sanitizeFileName(name) {
    return String(name || 'media')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140) || 'media';
  }

  function uniqueName(name, used) {
    const clean = sanitizeFileName(name);
    if (!used.has(clean)) {
      used.add(clean);
      return clean;
    }
    const dot = clean.lastIndexOf('.');
    const base = dot > -1 ? clean.slice(0, dot) : clean;
    const ext = dot > -1 ? clean.slice(dot) : '';
    let i = 2;
    while (used.has(`${base}-${i}${ext}`)) i++;
    const finalName = `${base}-${i}${ext}`;
    used.add(finalName);
    return finalName;
  }

  function extFromContentType(type, mediaType) {
    type = (type || '').toLowerCase();
    if (type.includes('mpeg') || type.includes('mp3')) return '.mp3';
    if (type.includes('wav')) return '.wav';
    if (type.includes('ogg')) return '.ogg';
    if (type.includes('aac')) return '.aac';
    if (type.includes('webm')) return '.webm';
    if (type.includes('mp4')) return mediaType === 'audio' ? '.m4a' : '.mp4';
    if (type.includes('m4a')) return '.m4a';
    return mediaType === 'video' ? '.mp4' : '.mp3';
  }

  function pageInfo() {
    const parts = location.pathname.split('/').filter(Boolean);
    return {
      seller: sanitizeFileName(parts[0] || 'fiverr'),
      slug: sanitizeFileName(parts[1] || 'gig')
    };
  }

  function cleanUrl(raw) {
    if (!raw) return '';
    let url = String(raw)
      .replace(/&amp;/g, '&')
      .replace(/\\u002F/g, '/')
      .replace(/\\\//g, '/')
      .trim();
    // remove HTML/JSON trailing junk
    url = url.replace(/[),.;]+$/g, '');
    return url;
  }

  function normalizeCloudinaryUrl(raw) {
    let url = cleanUrl(raw);
    if (!url.startsWith(MEDIA_HOST)) return null;

    // 1) Fiverr audio transform URL.
    if (url.includes('/video/upload/') && url.includes('/t_fiverr_audio/')) {
      return { url: url.replace(/\?.*$/, ''), mediaType: 'audio' };
    }

    // 2) Audio delivery assets sometimes appear as preview images or delivery URLs.
    if (url.includes('/audio-attachments/')) {
      url = url.replace(/\?.*$/, '').replace(/\.png$/i, '').replace(/\.jpg$/i, '').replace(/\.jpeg$/i, '').replace(/\.webp$/i, '');
      url = url.replace(/\/video\/upload\/[^/]+\/t_delivery_large\//, '/video/upload/t_fiverr_audio/');
      url = url.replace(/\/video\/upload\/[^/]+\/t_smartwm\/t_delivery_large\//, '/video/upload/t_fiverr_audio/');
      url = url.replace(/\/video\/upload\/f_auto,q_auto,t_smartwm\/t_delivery_large\//, '/video/upload/t_fiverr_audio/');
      if (!url.includes('/t_fiverr_audio/')) {
        url = url.replace(/\/video\/upload\/.*?\/v1\/audio-attachments\//, '/video/upload/t_fiverr_audio/v1/audio-attachments/');
      }
      return { url, mediaType: 'audio' };
    }

    // 3) Direct Fiverr video URL, normally found in og:video.
    if (url.includes('/video/upload/') && (url.includes('/t_fiverr_hd/') || /\.(mp4|webm)(\?|$)/i.test(url))) {
      return { url: url.replace(/\?.*$/, ''), mediaType: 'video' };
    }

    // 4) Fiverr video preview thumbnail URL format:
    // https://fiverr-res.cloudinary.com/videos/so_...,t_main1,q_auto,f_auto/<publicId>/<filename>.png
    if (url.includes('/videos/')) {
      const m = url.match(/\/videos\/[^/]+\/([^/]+)\//);
      if (m?.[1]) {
        return { url: `${MEDIA_HOST}video/upload/t_fiverr_hd/${m[1]}`, mediaType: 'video' };
      }
    }

    // 5) Video preview under /video/upload/<transforms>/<publicId>/<thumbnail>.png
    // Convert one-segment public IDs to the downloadable HD video transform.
    if (url.includes('/video/upload/') && !url.includes('/t_fiverr_audio/')) {
      const noQuery = url.replace(/\?.*$/, '');
      const afterUpload = noQuery.split('/video/upload/')[1] || '';
      const parts = afterUpload.split('/').filter(Boolean);
      const last = parts.at(-1) || '';
      const maybeThumb = /\.(png|jpg|jpeg|webp)$/i.test(last);
      if (maybeThumb && parts.length >= 2) {
        const publicId = parts.at(-2);
        if (publicId && /^[a-z0-9_-]{8,}$/i.test(publicId)) {
          return { url: `${MEDIA_HOST}video/upload/t_fiverr_hd/${publicId}`, mediaType: 'video' };
        }
      }
    }

    return null;
  }

  function addNormalized(raw, map) {
    const item = normalizeCloudinaryUrl(raw);
    if (!item) return;
    const key = `${item.mediaType}:${item.url}`;
    if (!map.has(key)) map.set(key, item);
  }

  function extractUrls() {
    const map = new Map();

    // DOM media tags.
    document.querySelectorAll('audio, video, source').forEach(el => {
      [el.currentSrc, el.src, el.poster].forEach(src => addNormalized(src, map));
    });

    // Meta tags like og:video and og:image.
    document.querySelectorAll('meta[content]').forEach(el => addNormalized(el.content, map));

    // Already requested network resources. Useful after user clicks play once.
    try {
      performance.getEntriesByType('resource').forEach(entry => addNormalized(entry.name, map));
    } catch (_) {}

    // Page HTML / initial JSON / embedded React data.
    const html = document.documentElement.innerHTML;
    const re = /https:\/\/fiverr-res\.cloudinary\.com\/[^"'<>\\\s)]+/g;
    for (const match of html.matchAll(re)) addNormalized(match[0], map);

    // Any attribute that contains a Cloudinary URL.
    document.querySelectorAll('*').forEach(el => {
      for (const attr of el.attributes || []) {
        if (!attr.value.includes('fiverr-res.cloudinary.com')) continue;
        const attrMatches = attr.value.match(re) || [attr.value];
        attrMatches.forEach(value => addNormalized(value, map));
      }
    });

    return Array.from(map.values());
  }

  function nameFromUrl(item, index, contentType) {
    const { seller, slug } = pageInfo();
    let last = item.url.split('/').pop() || '';
    try { last = decodeURIComponent(last); } catch (_) {}
    last = last.replace(/\?.*$/, '').replace(/\.[a-z0-9]{2,5}$/i, '');

    const looksLikeId = /^[a-z0-9_-]{8,}$/i.test(last) && !/[\s-]/.test(last);
    const folder = item.mediaType === 'video' ? 'videos' : 'audios';
    const base = looksLikeId
      ? `${folder}/${seller}_${slug}_${item.mediaType}_${String(index).padStart(2, '0')}`
      : `${folder}/${seller}_${String(index).padStart(2, '0')}_${last}`;
    return sanitizeFileName(base + extFromContentType(contentType, item.mediaType)).replace(/-/g, (m, offset, str) => {
      // keep folder slash sanitized earlier changed slash to dash, restore first folder separator
      return m;
    });
  }

  function buildFileName(item, index, contentType) {
    const { seller, slug } = pageInfo();
    let last = item.url.split('/').pop() || '';
    try { last = decodeURIComponent(last); } catch (_) {}
    last = last.replace(/\?.*$/, '').replace(/\.[a-z0-9]{2,5}$/i, '');

    const looksLikeId = /^[a-z0-9_-]{8,}$/i.test(last) && !/[\s-]/.test(last);
    const folder = item.mediaType === 'video' ? 'videos' : 'audios';
    const baseName = looksLikeId
      ? `${seller}_${slug}_${item.mediaType}_${String(index).padStart(2, '0')}`
      : `${seller}_${item.mediaType}_${String(index).padStart(2, '0')}_${last}`;
    return `${folder}/${sanitizeFileName(baseName)}${extFromContentType(contentType, item.mediaType)}`;
  }

  // CRC32 table.
  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function dosDateTime(date = new Date()) {
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
    const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    return { time, date: dosDate };
  }

  function u16(n) { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, n, true); return b; }
  function u32(n) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n >>> 0, true); return b; }

  function concat(chunks) {
    const size = chunks.reduce((sum, c) => sum + c.length, 0);
    const out = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) { out.set(c, offset); offset += c.length; }
    return out;
  }

  function createZip(files) {
    const encoder = new TextEncoder();
    const localChunks = [];
    const centralChunks = [];
    let offset = 0;
    const { time, date } = dosDateTime();

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const data = file.data;
      const crc = crc32(data);
      const flags = 0x0800; // UTF-8 filename
      const method = 0; // no compression, safest for browser-only ZIP

      const local = concat([
        u32(0x04034b50), u16(20), u16(flags), u16(method), u16(time), u16(date),
        u32(crc), u32(data.length), u32(data.length), u16(nameBytes.length), u16(0),
        nameBytes, data
      ]);
      localChunks.push(local);

      const central = concat([
        u32(0x02014b50), u16(20), u16(20), u16(flags), u16(method), u16(time), u16(date),
        u32(crc), u32(data.length), u32(data.length), u16(nameBytes.length), u16(0), u16(0),
        u16(0), u16(0), u32(0), u32(offset), nameBytes
      ]);
      centralChunks.push(central);
      offset += local.length;
    }

    const centralDir = concat(centralChunks);
    const end = concat([
      u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(centralDir.length), u32(offset), u16(0)
    ]);

    return new Blob([concat([...localChunks, centralDir, end])], { type: 'application/zip' });
  }

  async function fetchMedia(item, index, usedNames) {
    const res = await fetch(item.url, { credentials: 'omit', cache: 'force-cache' });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const contentType = res.headers.get('content-type') || '';
    const data = new Uint8Array(await res.arrayBuffer());
    const name = uniqueName(buildFileName(item, index, contentType), usedNames);
    return { name, data, mediaType: item.mediaType };
  }

  async function run() {
    try {
      if (!location.hostname.endsWith('fiverr.com')) {
        return { ok: false, error: 'Open a Fiverr gig page first.' };
      }

      const items = extractUrls();
      if (!items.length) {
        return {
          ok: false,
          error: 'No audio/video URLs found. Click/play each sample once, wait 2 seconds, then run again.'
        };
      }

      const usedNames = new Set();
      const files = [];
      let failed = 0;

      for (let i = 0; i < items.length; i++) {
        try {
          files.push(await fetchMedia(items[i], i + 1, usedNames));
        } catch (err) {
          console.warn('Failed to download:', items[i], err);
          failed++;
        }
      }

      if (!files.length) {
        return { ok: false, error: 'Found URLs, but none could be downloaded. Check console for CORS/network errors.' };
      }

      const { seller, slug } = pageInfo();
      const zipName = sanitizeFileName(`${seller}_${slug}_media.zip`);
      const blob = createZip(files);
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = zipName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);

      return {
        ok: true,
        downloaded: files.length,
        audio: files.filter(f => f.mediaType === 'audio').length,
        video: files.filter(f => f.mediaType === 'video').length,
        failed
      };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  }

  window.__fiverrMediaZipDownloader = { run, extractUrls };
})();
