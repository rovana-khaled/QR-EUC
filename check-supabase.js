/*
 * فحص سريع للاتصال بـ Supabase.
 * التشغيل:  node check-supabase.js
 * بيقولك: المفاتيح صح؟ الجدول موجود؟ مخزن الصور موجود؟
 */
const fs = require('fs');
const path = require('path');

(function loadEnv() {
  const envFile = path.join(__dirname, '.env');
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const m = /^\s*([\w.-]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    if (!(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["'](.*)["']$/, '$1');
  }
})();

const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const key = process.env.SUPABASE_KEY || '';
const bucket = process.env.SUPABASE_BUCKET || 'people-images';

const ok = (m) => console.log('  ✔ ' + m);
const bad = (m) => console.log('  ✘ ' + m);

(async () => {
  console.log('\nفحص إعدادات Supabase\n');

  if (!url) return bad('SUPABASE_URL ناقص في ملف .env');
  ok('SUPABASE_URL: ' + url);

  if (!key) {
    bad('SUPABASE_KEY فاضي في ملف .env');
    console.log('\n    هاتيه من: Project Settings ← API Keys ← service_role ← Reveal');
    console.log('    والصقيه في السطر: SUPABASE_KEY=...\n');
    return;
  }
  ok('SUPABASE_KEY: موجود (' + key.slice(0, 6) + '…' + key.slice(-4) + ')');

  const headers = { apikey: key, Authorization: `Bearer ${key}` };

  // 1) الجدول
  try {
    const res = await fetch(`${url}/rest/v1/people?select=id&limit=1`, { headers });
    const text = await res.text();
    if (res.status === 401 || res.status === 403) {
      bad('المفتاح مرفوض (401/403) — اتأكدي إنك ناسخة مفتاح service_role كامل');
      return;
    }
    if (res.status === 404 || /relation .* does not exist|Could not find the table/i.test(text)) {
      bad('جدول people مش موجود — شغّلي محتوى supabase-setup.sql في SQL Editor');
    } else if (!res.ok) {
      bad(`الجدول: خطأ ${res.status} — ${text.slice(0, 160)}`);
    } else {
      const rows = JSON.parse(text);
      ok(`جدول people موجود (فيه ${rows.length ? 'بيانات' : 'لسه فاضي'})`);
    }
  } catch (err) {
    bad('فشل الاتصال بالسيرفر: ' + err.message);
    return;
  }

  // 2) مخزن الصور
  try {
    const res = await fetch(`${url}/storage/v1/bucket/${bucket}`, { headers });
    const text = await res.text();
    if (res.ok) {
      const info = JSON.parse(text);
      ok(`مخزن الصور "${bucket}" موجود` + (info.public ? ' وعام (الصور هتفتح في المتصفح)' : ''));
      if (!info.public) bad('المخزن مش عام — الصور مش هتظهر. شغّلي supabase-setup.sql تاني');
    } else if (res.status === 404) {
      bad(`مخزن الصور "${bucket}" مش موجود — شغّلي supabase-setup.sql`);
    } else {
      bad(`المخزن: خطأ ${res.status} — ${text.slice(0, 160)}`);
    }
  } catch (err) {
    bad('فشل فحص المخزن: ' + err.message);
  }

  // 3) عدد الأسماء المحلية اللي ممكن تتنقل
  const dataFile = path.join(__dirname, 'data', 'people.json');
  if (fs.existsSync(dataFile)) {
    try {
      const rows = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
      if (rows.length) console.log(`\n  فيه ${rows.length} اسم في الملف المحلي — لنقلهم: node migrate-to-supabase.js`);
    } catch {}
  }

  console.log('');
})();
