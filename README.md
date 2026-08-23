# دليل الأسماء والصور

موقع بصفحتين:

- **`/`** — بحث بالاسم. الضغط على أي اسم بيفتح صورته (أو الـ QR) في بوب أب.
- **`/add`** — إضافة اسم مع **صورة** أو مع **لينك بيتحوّل QR** أوتوماتيك، وتحتها لستة الأسماء مع إمكانية الحذف.

البحث متسامح: مش بيفرق بين **ة/ه**، **أ إ آ/ا**، **ى/ي**، ولا بيهتم بالمسافات ولا التشكيل ولا حروف الإنجليزي الكبيرة/الصغيرة.

---

## التشغيل محليًا

```bash
npm install
node server.js
```

هيفتح على <http://localhost:3000> (لو البورت مشغول بياخد اللي بعده أوتوماتيك).

من غير إعدادات Supabase بيخزّن محليًا في `data/people.json` ومجلد `uploads/`.

---

## الرفع أونلاين

### 1) Supabase (مطلوب قبل الرفع)

على السيرفرات الملفات بتتمسح مع كل نشر، فلازم قاعدة بيانات:

1. اعملي مشروع على <https://supabase.com>
2. **SQL Editor ← New query** ← الصقي محتوى [`supabase-setup.sql`](supabase-setup.sql) ← **Run**
3. **Project Settings ← API Keys** ← انسخي **Project URL** ومفتاح **service_role**

للتجربة محليًا: انسخي [`.env.example`](.env.example) باسم `.env` وحطي القيم، وبعدين:

```bash
node check-supabase.js        # يتأكد إن كل حاجة متظبطة
node migrate-to-supabase.js   # ينقل البيانات المحلية للداتابيز (اختياري)
```

### 2) GitHub

```bash
git remote add origin https://github.com/<اسم-المستخدم>/<اسم-الريبو>.git
git branch -M main
git push -u origin main
```

> ملف `.env` مش بيترفع (موجود في `.gitignore`) — المفتاح سرّي وما ينفعش يتحط على GitHub.

### 3) Vercel

1. <https://vercel.com/new> ← اختاري الريبو ← **Import**
2. قبل **Deploy**، من **Environment Variables** ضيفي:

   | الاسم | القيمة |
   |---|---|
   | `SUPABASE_URL` | رابط المشروع من Supabase |
   | `SUPABASE_KEY` | مفتاح service_role |
   | `SUPABASE_BUCKET` | `people-images` |

3. **Deploy**

لو نسيتي المتغيرات، الموقع هيفتح لكن أي إضافة أو قراءة هترجّع رسالة بتقول إن بيانات Supabase ناقصة.

---

## الملفات

| الملف | بيعمل إيه |
|---|---|
| `handler.js` | منطق الموقع كله (الصفحات + الـ API) |
| `server.js` | تشغيل محلي |
| `api/index.js` | نقطة الدخول على Vercel |
| `db.js` | التخزين: Supabase أو ملف محلي |
| `public/` | الصفحات والستايل والسكربت |
| `supabase-setup.sql` | إنشاء الجدول ومخزن الصور |
| `check-supabase.js` | فحص الاتصال والإعدادات |
| `migrate-to-supabase.js` | نقل البيانات المحلية للداتابيز |

## ملاحظات

- أقصى حجم للصورة: **1 ميجابايت** (متحقق منه في المتصفح وفي السيرفر).
- الصور بتتخزن في **Supabase Storage** لما الداتابيز تكون متظبطة، وفي مجلد `uploads/` لما التخزين يكون محلي.
