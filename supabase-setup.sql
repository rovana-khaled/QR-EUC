-- شغّل الكود ده مرة واحدة في Supabase من: SQL Editor > New query > Run

-- 1) جدول الأسماء
create table if not exists public.people (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  image       text not null,
  image_path  text,
  link        text,
  created_at  timestamptz not null default now()
);

-- لو الجدول كان معمول قبل كده من غير عمود اللينك
alter table public.people add column if not exists link text;

create index if not exists people_created_at_idx on public.people (created_at desc);

-- 2) تفعيل الحماية: مفيش حد يقدر يقرا أو يكتب من المتصفح مباشرة.
--    السيرفر بتاعنا بيستخدم مفتاح service_role اللي بيتخطى الحماية دي.
alter table public.people enable row level security;

-- 3) مخزن الصور (bucket) — عام عشان الصور تفتح في المتصفح
insert into storage.buckets (id, name, public)
values ('people-images', 'people-images', true)
on conflict (id) do update set public = true;
