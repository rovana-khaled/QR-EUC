/*
 * منطق الموقع كله (الصفحات + الـ API).
 * بيتستخدم في مكانين:
 *   - server.js     لما تشغّلي الموقع على جهازك
 *   - api/index.js  لما الموقع يترفع على Vercel
 */
const fs = require('fs');
const path = require('path');

/* تحميل متغيرات البيئة من ملف .env لو موجود (محليًا بس؛ على Vercel بيجيبها من الإعدادات) */
(function loadEnv() {
  const envFile = path.join(__dirname, '.env');
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const m = /^\s*([\w.-]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    const value = m[2].replace(/^["'](.*)["']$/, '$1');
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
})();

const QRCode = require('qrcode');
const { createStore } = require('./db');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_IMAGE_BYTES = 1024 * 1024; // 1 ميجابايت للصورة الواحدة

const store = createStore();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const EXT_BY_MIME = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

/*
 * بيحط رقم نسخة على الستايل والسكربت في صفحات HTML (مثلًا style.css?v=1712...)
 * الرقم بيتغير مع كل تعديل، فالمتصفح بيجيب الجديد لوحده من غير Ctrl+Shift+R
 */
function withAssetVersions(html) {
  return html.replace(/(href|src)="\/(style\.css|app\.js)"/g, (match, attr, file) => {
    try {
      const stamp = Math.floor(fs.statSync(path.join(PUBLIC_DIR, file)).mtimeMs);
      return `${attr}="/${file}?v=${stamp}"`;
    } catch {
      return match;
    }
  });
}

function sendFile(res, filePath, status = 200) {
  fs.readFile(filePath, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.html') buf = Buffer.from(withAssetVersions(buf.toString('utf8')), 'utf8');
    res.writeHead(status, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': buf.length,
      // الصور بس هي اللي بتتكاش؛ الصفحات والستايل لأ عشان أي تعديل يبان فورًا
      'Cache-Control': ['.html', '.css', '.js'].includes(ext) ? 'no-store' : 'public, max-age=3600',
    });
    res.end(buf);
  });
}

function readBody(req, limitBytes = Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let exceeded = false;
    const chunks = [];

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        // بنوقف التخزين لكن بنكمل استقبال الطلب لآخره،
        // عشان رسالة الخطأ توصل للمتصفح بدل ما الاتصال يتقطع
        exceeded = true;
        chunks.length = 0;
        if (size > limitBytes * 20) req.destroy(); // حماية من الطلبات الضخمة جدًا
      } else {
        chunks.push(chunk);
      }
    });

    req.on('end', () => {
      if (exceeded) reject(new Error('too_large'));
      else resolve(Buffer.concat(chunks));
    });

    req.on('error', reject);
  });
}

/*
 * بيوحّد شكل النص عشان البحث ما يفرقش بين:
 * ة/ه ، أ إ آ/ا ، ى/ي ، والتشكيل والمسافات وحروف كبيرة/صغيرة
 */
function normalizeText(value) {
  return String(value || '')
    .replace(/[ً-ْٰـ]/g, '') // تشكيل وتطويل
    .replace(/[أإآٱ]/g, 'ا') // أ إ آ ٱ -> ا
    .replace(/ة/g, 'ه') // ة -> ه
    .replace(/[ىی]/g, 'ي') // ى -> ي
    .replace(/ؤ/g, 'و') // ؤ -> و
    .replace(/ئ/g, 'ي') // ئ -> ي
    .replace(/\s+/g, '') // كل المسافات
    .toLowerCase();
}

/* بيفك الـ data URL لصورة جاهزة للتخزين */
function parseDataUrl(dataUrl) {
  const match = /^data:([\w.+/-]+);base64,(.+)$/s.exec(dataUrl || '');
  if (!match) return null;

  const mime = match[1].toLowerCase();
  const ext = EXT_BY_MIME[mime];
  if (!ext) return null;

  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length) return null;
  if (buffer.length > MAX_IMAGE_BYTES) return 'too_large';

  return { buffer, ext, mime };
}

/* بيظبط اللينك ويتأكد إنه صالح، وبيرجع نصه النهائي */
function normalizeLink(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  if (text.length > 2000) return null;

  const withScheme = /^[a-z][\w+.-]*:\/\//i.test(text) ? text : 'https://' + text;
  try {
    const parsed = new URL(withScheme);
    if (!/^https?:$/.test(parsed.protocol)) return null;
    if (!parsed.hostname.includes('.')) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/* بيحوّل اللينك لصورة QR (PNG) */
async function makeQr(link) {
  return QRCode.toBuffer(link, {
    type: 'png',
    width: 700,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#0f1220ff', light: '#ffffffff' },
  });
}

async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  try {
    // ---- API ----
    if (pathname === '/api/people' && req.method === 'GET') {
      const q = normalizeText(url.searchParams.get('q'));
      let people = await store.list();
      if (q) people = people.filter((p) => normalizeText(p.name).includes(q));
      return sendJson(res, 200, people);
    }

    // معاينة الـ QR في صفحة الإضافة
    if (pathname === '/api/qr' && req.method === 'GET') {
      const link = normalizeLink(url.searchParams.get('link'));
      if (!link) return sendJson(res, 400, { error: 'اللينك مش صحيح' });

      const buf = await makeQr(link);
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store',
      });
      return res.end(buf);
    }

    if (pathname === '/api/people' && req.method === 'POST') {
      let payload;
      try {
        payload = JSON.parse((await readBody(req)).toString('utf8'));
      } catch (err) {
        const tooLarge = err && err.message === 'too_large';
        return sendJson(res, tooLarge ? 413 : 400, {
          error: tooLarge ? 'الصورة لازم تكون أقل من 1 ميجابايت' : 'بيانات غير صالحة',
        });
      }

      const name = String(payload.name || '').trim();
      if (!name) return sendJson(res, 400, { error: 'الاسم مطلوب' });
      if (name.length > 120) return sendJson(res, 400, { error: 'الاسم طويل جدًا' });

      // الطريقة الأولى: لينك بيتحوّل QR
      if (payload.link) {
        const link = normalizeLink(payload.link);
        if (!link) return sendJson(res, 400, { error: 'اللينك مش صحيح — لازم يكون زي https://example.com' });

        const buffer = await makeQr(link);
        const person = await store.create({ name, buffer, ext: '.png', mime: 'image/png', link });
        return sendJson(res, 201, person);
      }

      // الطريقة التانية: صورة مرفوعة
      const image = parseDataUrl(payload.image);
      if (image === 'too_large') return sendJson(res, 413, { error: 'الصورة لازم تكون أقل من 1 ميجابايت' });
      if (!image) return sendJson(res, 400, { error: 'لازم تحطي صورة أو لينك' });

      const person = await store.create({ name, ...image });
      return sendJson(res, 201, person);
    }

    if (/^\/api\/people\/[\w-]+$/.test(pathname) && req.method === 'DELETE') {
      const id = pathname.split('/').pop();
      const removed = await store.remove(id);
      if (!removed) return sendJson(res, 404, { error: 'غير موجود' });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    // ---- الصور المرفوعة محليًا (لما التخزين يكون ملفات) ----
    if (pathname.startsWith('/uploads/')) {
      if (store.kind !== 'file') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const file = path.join(store.uploadsDir, path.basename(pathname));
      if (!file.startsWith(store.uploadsDir)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }
      return sendFile(res, file);
    }

    // ---- الصفحات ----
    if (pathname === '/' || pathname === '/index.html') return sendFile(res, path.join(PUBLIC_DIR, 'index.html'));
    if (pathname === '/add' || pathname === '/add/' || pathname === '/add.html') return sendFile(res, path.join(PUBLIC_DIR, 'add.html'));

    // ---- باقي الملفات ----
    const safePath = path.normalize(path.join(PUBLIC_DIR, pathname));
    if (safePath.startsWith(PUBLIC_DIR) && fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
      return sendFile(res, safePath);
    }

    return sendFile(res, path.join(PUBLIC_DIR, 'index.html'), 404);
  } catch (err) {
    console.error('خطأ:', err.message);
    if (!res.headersSent) sendJson(res, 500, { error: err.message || 'حصل خطأ في السيرفر' });
  }
}

module.exports = handler;
module.exports.store = store;
