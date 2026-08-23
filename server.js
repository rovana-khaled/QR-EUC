/*
 * تشغيل الموقع محليًا على جهازك:  node server.js
 * (على Vercel بيشتغل من api/index.js بدل الملف ده)
 */
const http = require('http');
const handler = require('./handler');

const PORT = process.env.PORT || 3000;
const server = http.createServer(handler);

// لو البورت مشغول ببرنامج تاني، بنجرب اللي بعده أوتوماتيك
let attempts = 0;
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && attempts < 20) {
    const next = Number(PORT) + ++attempts;
    console.log(`البورت ${Number(PORT) + attempts - 1} مشغول، بجرب ${next}...`);
    server.listen(next);
    return;
  }
  throw err;
});

server.listen(PORT, () => {
  const port = server.address().port;
  const labels = {
    supabase: 'Supabase',
    file: 'ملف محلي (data/people.json)',
    'missing-config': 'غير مضبوط — بيانات Supabase ناقصة',
  };
  console.log(`التخزين: ${labels[handler.store.kind] || handler.store.kind}`);
  console.log(`Server running: http://localhost:${port}`);
  console.log(`   الصفحة الرئيسية (بحث): http://localhost:${port}/`);
  console.log(`   صفحة الإضافة:          http://localhost:${port}/add`);
});
