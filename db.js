/*
 * طبقة تخزين البيانات.
 * بتشتغل بـ Supabase لو متغيرات البيئة موجودة، وغير كده بترجع لملف JSON المحلي.
 * كل الدوال بترجع الأشكال دي: { id, name, image, link, createdAt }
 * (link بيكون موجود لما الصورة تكون QR متولّد من لينك)
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;

/* ---------------- تخزين محلي (ملف JSON + مجلد صور) ---------------- */
function createFileStore() {
  const UPLOADS_DIR = process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : path.join(ROOT, 'uploads');
  const DATA_FILE = process.env.DATA_FILE ? path.resolve(process.env.DATA_FILE) : path.join(ROOT, 'data', 'people.json');

  for (const dir of [UPLOADS_DIR, path.dirname(DATA_FILE)]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]', 'utf8');

  const readAll = () => {
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const writeAll = (rows) => fs.writeFileSync(DATA_FILE, JSON.stringify(rows, null, 2), 'utf8');

  return {
    kind: 'file',
    uploadsDir: UPLOADS_DIR,

    async list() {
      return readAll().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    },

    async create({ name, buffer, ext, link = null }) {
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buffer);

      const person = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        name,
        image: `/uploads/${fileName}`,
        link,
        createdAt: Date.now(),
      };
      const rows = readAll();
      rows.push(person);
      writeAll(rows);
      return person;
    },

    async remove(id) {
      const rows = readAll();
      const idx = rows.findIndex((p) => p.id === id);
      if (idx === -1) return false;

      const [removed] = rows.splice(idx, 1);
      writeAll(rows);

      const file = path.join(UPLOADS_DIR, path.basename(removed.image || ''));
      if (file.startsWith(UPLOADS_DIR) && fs.existsSync(file)) {
        try { fs.unlinkSync(file); } catch {}
      }
      return true;
    },
  };
}

/* ---------------- Supabase (REST API مباشرة، من غير مكتبات) ---------------- */
function createSupabaseStore({ url, key, bucket }) {
  const base = url.replace(/\/+$/, '');
  const headers = { apikey: key, Authorization: `Bearer ${key}` };

  async function rest(pathAndQuery, options = {}) {
    const res = await fetch(`${base}/rest/v1/${pathAndQuery}`, {
      ...options,
      headers: { ...headers, 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase: ${res.status} ${text}`);
    return text ? JSON.parse(text) : null;
  }

  const toPerson = (row) => ({
    id: row.id,
    name: row.name,
    image: row.image,
    link: row.link || null,
    createdAt: new Date(row.created_at).getTime(),
  });

  return {
    kind: 'supabase',

    async list() {
      const rows = await rest('people?select=*&order=created_at.desc');
      return (rows || []).map(toPerson);
    },

    async create({ name, buffer, ext, mime, link = null }) {
      const objectPath = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;

      const up = await fetch(`${base}/storage/v1/object/${bucket}/${objectPath}`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': mime, 'x-upsert': 'true' },
        body: buffer,
      });
      if (!up.ok) throw new Error(`Supabase Storage: ${up.status} ${await up.text()}`);

      const publicUrl = `${base}/storage/v1/object/public/${bucket}/${objectPath}`;
      const inserted = await rest('people', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify([{ name, image: publicUrl, image_path: objectPath, link }]),
      });
      return toPerson(inserted[0]);
    },

    async remove(id) {
      const rows = await rest(`people?id=eq.${encodeURIComponent(id)}&select=image_path`, {
        method: 'DELETE',
        headers: { Prefer: 'return=representation' },
      });
      if (!rows || !rows.length) return false;

      const objectPath = rows[0].image_path;
      if (objectPath) {
        try {
          await fetch(`${base}/storage/v1/object/${bucket}/${objectPath}`, { method: 'DELETE', headers });
        } catch {}
      }
      return true;
    },
  };
}

/* لما الموقع يكون مرفوع أونلاين من غير بيانات Supabase — بيوضّح المشكلة بدل ما يقع */
function createMissingConfigStore() {
  const fail = () => {
    throw new Error('الموقع مرفوع أونلاين لكن بيانات Supabase ناقصة — ضيفي SUPABASE_URL و SUPABASE_KEY في إعدادات المشروع على Vercel');
  };
  return { kind: 'missing-config', list: fail, create: fail, remove: fail };
}

function createStore() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  const bucket = process.env.SUPABASE_BUCKET || 'people-images';

  if (url && key) return createSupabaseStore({ url, key, bucket });

  // على السيرفرات (زي Vercel) الملفات بتتمسح مع كل نشر، فالتخزين بملف مش هينفع
  if (process.env.VERCEL) return createMissingConfigStore();

  return createFileStore();
}

module.exports = { createStore, createFileStore, createSupabaseStore, createMissingConfigStore };
