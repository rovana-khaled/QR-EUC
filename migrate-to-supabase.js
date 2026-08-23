/*
 * نقل البيانات الموجودة في data/people.json ومجلد uploads إلى Supabase.
 * التشغيل:  node migrate-to-supabase.js
 * لازم يكون ملف .env متظبط الأول.
 */
const fs = require('fs');
const path = require('path');

(function loadEnv() {
  const envFile = path.join(__dirname, '.env');
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([\w.-]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    if (!(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["'](.*)["']$/, '$1');
  }
})();

const { createSupabaseStore } = require('./db');

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

(async () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) {
    console.error('ناقص SUPABASE_URL أو SUPABASE_KEY في ملف .env');
    process.exit(1);
  }

  const dataFile = path.join(__dirname, 'data', 'people.json');
  const uploadsDir = path.join(__dirname, 'uploads');
  if (!fs.existsSync(dataFile)) {
    console.log('مفيش ملف بيانات محلي — مفيش حاجة تتنقل.');
    return;
  }

  const rows = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  if (!rows.length) {
    console.log('الملف المحلي فاضي — مفيش حاجة تتنقل.');
    return;
  }

  const store = createSupabaseStore({ url, key, bucket: process.env.SUPABASE_BUCKET || 'people-images' });

  let ok = 0;
  let failed = 0;
  for (const row of rows) {
    const file = path.join(uploadsDir, path.basename(row.image || ''));
    if (!fs.existsSync(file)) {
      console.log(`تخطّي "${row.name}" — الصورة مش موجودة على الهارد`);
      failed++;
      continue;
    }
    const ext = path.extname(file).toLowerCase();
    try {
      await store.create({
        name: row.name,
        buffer: fs.readFileSync(file),
        ext,
        mime: MIME_BY_EXT[ext] || 'application/octet-stream',
        link: row.link || null,
      });
      console.log(`تم نقل: ${row.name}`);
      ok++;
    } catch (err) {
      console.error(`فشل نقل "${row.name}": ${err.message}`);
      failed++;
    }
  }

  console.log(`\nخلص. اتنقل ${ok} | فشل ${failed}`);
  console.log('الملف المحلي data/people.json ما اتمسحش — سيبه كنسخة احتياطية.');
})();
