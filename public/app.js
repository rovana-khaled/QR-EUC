/* أدوات مشتركة بين صفحة البحث وصفحة الإضافة */
const NamesApp = (() => {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

  let box, boxImg, boxCap;
  let ask, askText, askYes, askNo, askResolve;

  function ensureLightbox() {
    if (box) return;
    box = document.createElement('div');
    box.className = 'lightbox';
    box.innerHTML =
      '<button class="close" type="button" aria-label="إغلاق">&times;</button>' +
      '<img alt=""><div class="cap"></div>';
    document.body.appendChild(box);
    boxImg = box.querySelector('img');
    boxCap = box.querySelector('.cap');

    box.querySelector('.close').addEventListener('click', closeImage);
    box.addEventListener('click', (e) => { if (e.target !== boxImg) closeImage(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeImage(); });
  }

  function openImage(person) {
    ensureLightbox();
    boxImg.src = person.image;
    boxImg.alt = person.name;
    boxCap.textContent = person.name;
    box.classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  function closeImage() {
    if (!box) return;
    box.classList.remove('show');
    boxImg.src = '';
    document.body.style.overflow = '';
  }

  /* بوب أب تأكيد الحذف بدل رسالة المتصفح */
  function ensureConfirm() {
    if (ask) return;
    ask = document.createElement('div');
    ask.className = 'modal';
    ask.innerHTML =
      '<div class="modal-card">' +
        '<div class="modal-title">تأكيد الحذف</div>' +
        '<div class="modal-text"></div>' +
        '<div class="modal-actions">' +
          '<button class="btn" type="button" data-no>إلغاء</button>' +
          '<button class="btn btn-danger" type="button" data-yes>حذف</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(ask);
    askText = ask.querySelector('.modal-text');
    askYes = ask.querySelector('[data-yes]');
    askNo = ask.querySelector('[data-no]');

    askYes.addEventListener('click', () => answer(true));
    askNo.addEventListener('click', () => answer(false));
    ask.addEventListener('click', (e) => { if (e.target === ask) answer(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && ask.classList.contains('show')) answer(false);
    });
  }

  function answer(value) {
    ask.classList.remove('show');
    document.body.style.overflow = '';
    if (askResolve) { askResolve(value); askResolve = null; }
  }

  function confirmDelete(name) {
    ensureConfirm();
    askText.textContent = `هتحذف "${name}" نهائيًا. متأكد؟`;
    ask.classList.add('show');
    document.body.style.overflow = 'hidden';
    askYes.focus();
    return new Promise((resolve) => { askResolve = resolve; });
  }

  async function fetchPeople() {
    try {
      const res = await fetch('/api/people');
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  async function deletePerson(id) {
    await fetch('/api/people/' + id, { method: 'DELETE' });
  }

  /* رسم الأسماء: كل اسم في صف منفصل، الضغط على الاسم يفتح الصورة في بوب أب */
  function renderRows(container, list, { allowDelete = false } = {}) {
    container.innerHTML = list.map((p) => `
      <div class="row" data-id="${esc(p.id)}">
        <button class="name" type="button" data-open="${esc(p.id)}">${esc(p.name)}</button>
        ${allowDelete ? `<button class="icon-btn" type="button" data-del="${esc(p.id)}" title="حذف" aria-label="حذف">&times;</button>` : ''}
      </div>`).join('');
  }

  function bindRows(container, { getPeople, onDeleted }) {
    container.addEventListener('click', async (e) => {
      const del = e.target.closest('[data-del]');
      if (del) {
        const person = getPeople().find((p) => p.id === del.dataset.del);
        if (await confirmDelete(person ? person.name : '')) {
          await deletePerson(del.dataset.del);
          if (onDeleted) onDeleted();
        }
        return;
      }
      const open = e.target.closest('[data-open]');
      if (open) {
        const person = getPeople().find((p) => p.id === open.dataset.open);
        if (person) openImage(person);
      }
    });
  }

  return { esc, normalizeText, fetchPeople, renderRows, bindRows, openImage, confirmDelete };
})();
