(() => {
  const Cloud = window.MorajaatnaCloud;
  let cloudStatus = Cloud?.configured ? 'loading' : 'unconfigured';
  let familyData = null;
  window.MorajaatnaSession = { user: null };
  const container = document.getElementById('view');
  const headline = (title, text) => `<div class="cloud-gate"><div class="cloud-gate-card"><span class="brand-mark">م</span><h1>${title}</h1><p>${text}</p></div></div>`;
  window.decorateFamilyProgress = () => document.querySelectorAll('.review-item,.today-list').forEach(row => {
    const check = row.querySelector('[data-check-mode]'), small = row.querySelector('.item-main small');
    if (!check || !small) return;
    const n = Number(check.dataset.checkN), mode = check.dataset.checkMode;
    const names = state.members.filter(m => state.done[m.id]?.[mode]?.[n]).map(m => m.name);
    small.textContent = `${row.dataset.baseSub || small.textContent.split(' · أتمها:')[0]}${names.length ? ' · أتمها: ' + names.join('، ') : ''}`;
    row.dataset.baseSub ||= small.textContent.split(' · أتمها:')[0];
  });
  window.morajaatnaRenderGate = () => {
    if (cloudStatus === 'ready') return false;
    if (cloudStatus === 'loading') container.innerHTML = headline('مراجعتنا', 'جارٍ تحميل حساب الأسرة...');
    if (cloudStatus === 'unconfigured') container.innerHTML = `${headline('نحتاج ربط الأسرة أولًا','لإظهار إنجاز كل فرد لباقي الأسرة، اربط التطبيق بمشروع الأسرة السحابي. ملف إعداد الربط موجود مع ملفات التطبيق.') }<div class="cloud-gate-card cloud-help"><b>الخطوة المطلوبة</b><p>ننشئ مشروعًا مجانيًا باسمك، ثم نضيف عنوانه ومفتاحه العام هنا. لا تشارك كلمة المرور أو المفتاح السري.</p><button class="button" id="cloudInstructions">عرض خطوات الربط</button></div>`;
    if (cloudStatus === 'auth') authScreen();
    if (cloudStatus === 'family') familyScreen();
    return true;
  };
  function authScreen() {
    container.innerHTML = `${headline('أهلًا بكم في مراجعتنا','سجّل دخولك أو أنشئ حسابًا لتبدأ المراجعة مع أسرتك')}<div class="cloud-gate-card cloud-form"><div class="auth-tabs"><button class="button small" id="authTabIn">تسجيل الدخول</button><button class="button secondary small" id="authTabUp">حساب جديد</button></div><form id="authForm"><label>البريد الإلكتروني<input class="input" id="authEmail" type="email" required autocomplete="email" placeholder="name@example.com"></label><label>كلمة المرور<input class="input" id="authPassword" type="password" minlength="6" required autocomplete="current-password" placeholder="٦ أحرف على الأقل"></label><button class="button" id="authSubmit">تسجيل الدخول</button><div class="cloud-message" id="authMessage"></div></form></div>`;
    let signup = false;
    const choose = value => { signup = value; document.getElementById('authSubmit').textContent = signup ? 'إنشاء الحساب' : 'تسجيل الدخول'; document.getElementById('authPassword').autocomplete = signup ? 'new-password' : 'current-password'; };
    document.getElementById('authTabIn').onclick = () => choose(false);
    document.getElementById('authTabUp').onclick = () => choose(true);
    document.getElementById('authForm').onsubmit = async e => {
      e.preventDefault(); const message = document.getElementById('authMessage'); message.textContent = 'لحظة واحدة...';
      const email = document.getElementById('authEmail').value.trim(), password = document.getElementById('authPassword').value;
      const result = signup ? await Cloud.signUp(email, password) : await Cloud.signIn(email, password);
      if (result.error) { message.textContent = result.error.message; return; }
      if (signup && !result.data.session) { message.textContent = 'افتح رسالة التأكيد التي أُرسلت لبريدك، ثم ارجع وسجّل الدخول.'; return; }
      window.MorajaatnaSession.user = result.data.user || result.data.session?.user;
      await resolveUser();
    };
  }
  function familyScreen() {
    container.innerHTML = `${headline('ابدأوا معًا','أنشئ أسرتكم أو انضم لأسرة موجودة')}<div class="cloud-gate-card cloud-form"><label>اسمك داخل التطبيق<input class="input" id="familyDisplayName" maxlength="40" placeholder="اسمك"></label><div class="auth-tabs"><button class="button small" id="createFamilyTab">إنشاء أسرة</button><button class="button secondary small" id="joinFamilyTab">الانضمام برمز</button></div><div id="familyFields"><label>اسم الأسرة<input class="input" id="familyName" maxlength="80" placeholder="أسرة أحمد"></label></div><button class="button" id="familySubmit">إنشاء الأسرة</button><div class="cloud-message" id="familyMessage"></div></div>`;
    let joining = false;
    const select = value => { joining = value; document.getElementById('familyFields').innerHTML = joining ? '<label>رمز الدعوة<input class="input" id="familyCode" maxlength="8" placeholder="مثال: A1B2C3D4"></label>' : '<label>اسم الأسرة<input class="input" id="familyName" maxlength="80" placeholder="أسرة أحمد"></label>'; document.getElementById('familySubmit').textContent = joining ? 'انضم للأسرة' : 'إنشاء الأسرة'; };
    document.getElementById('createFamilyTab').onclick = () => select(false);
    document.getElementById('joinFamilyTab').onclick = () => select(true);
    document.getElementById('familySubmit').onclick = async () => {
      const displayName = document.getElementById('familyDisplayName').value.trim(), message = document.getElementById('familyMessage');
      if (!displayName) { message.textContent = 'اكتب اسمك الأول.'; return; }
      try {
        if (joining) await Cloud.joinFamily(document.getElementById('familyCode').value.trim(), displayName);
        else await Cloud.createFamily(document.getElementById('familyName').value.trim(), displayName);
        await refreshFamily();
      } catch (e) { message.textContent = e.message; }
    };
  }
  async function resolveUser() {
    cloudStatus = 'loading'; render();
    try {
      const member = await Cloud.getMembership(window.MorajaatnaSession.user.id);
      cloudStatus = member ? 'ready' : 'family';
      if (member) await refreshFamily(); else render();
    } catch (e) { cloudStatus = 'auth'; render(); toast('تعذر تحميل حسابك: ' + e.message); }
  }
  async function refreshFamily() {
    const user = window.MorajaatnaSession.user;
    familyData = await Cloud.loadFamily(user.id);
    if (!familyData.membership) { cloudStatus = 'family'; render(); return; }
    state.members = familyData.members.map(m => ({ id: m.user_id, name: m.display_name, emoji: Array.from(m.display_name)[0] || 'م' }));
    state.active = user.id;
    state.done = {}; state.history = {};
    for (const row of familyData.progress) {
      if (!row.completed) continue;
      (state.done[row.user_id] || (state.done[row.user_id] = {}))[row.mode] ||= {};
      state.done[row.user_id][row.mode][row.item_number] = true;
      if (row.completed_at) {
        const date = new Date(row.completed_at).toISOString().slice(0, 10);
        (state.history[row.user_id] || (state.history[row.user_id] = {}))[date] ||= [];
        state.history[row.user_id][date].push({ mode: row.mode, n: row.item_number });
      }
    }
    if (familyData.events?.length) {
      state.history = {};
      for (const row of familyData.events) {
        (state.history[row.user_id] || (state.history[row.user_id] = {}))[row.reviewed_on] ||= [];
        state.history[row.user_id][row.reviewed_on].push({ mode: row.mode, n: row.item_number });
      }
    }
    if (familyData.preferences) {
      state.mode = familyData.preferences.mode; state.target = familyData.preferences.daily_target;
      state.targetUnit = familyData.preferences.target_unit || 'items'; state.planStyle = familyData.preferences.plan_style || 'repeat';
      state.juzStart = familyData.preferences.juz_start || 1; state.planKind = familyData.preferences.plan_kind || 'auto';
      state.selected = familyData.preferences.selected_items || [];
      state.reminder = familyData.preferences.reminder_enabled;
    }
    window.MorajaatnaFamilyInfo = familyData.membership.families;
    cloudStatus = 'ready'; save(); render();
    Cloud.subscribe(familyData.membership.family_id, () => {
      clearTimeout(window.morajaatnaSyncTimer);
      window.morajaatnaSyncTimer = setTimeout(() => refreshFamily().catch(e => toast('تعذر تحديث الأسرة: ' + e.message)), 250);
    });
  }
  window.showFamilyInvite = () => {
    const info = window.MorajaatnaFamilyInfo;
    modal(`<h2>ادعُ فردًا من الأسرة</h2><p>أرسل رمز الأسرة لأفرادك؛ ينشئ كل شخص حسابه ثم ينضم بهذا الرمز.</p><div class="invite-code">${info?.invite_code || '--------'}</div><p>${esc(info?.name || '')}</p><button class="button" type="button" id="copyInvite">نسخ الرمز</button>`);
    document.getElementById('copyInvite').onclick = async () => { try { await navigator.clipboard.writeText(info.invite_code); toast('تم نسخ رمز الأسرة'); } catch { toast(info.invite_code); } };
  };
  window.MorajaatnaCloudSignOut = async () => { await Cloud.signOut(); window.MorajaatnaSession.user = null; cloudStatus = 'auth'; render(); };
  document.getElementById('profileButton').onclick = () => {
    if (!Cloud?.configured) return;
    const menu = document.getElementById('profileMenu'); menu.classList.toggle('hidden');
    menu.innerHTML = `<button data-invite="1">رمز دعوة الأسرة</button><button data-signout="1">تسجيل الخروج</button>`;
    menu.querySelector('[data-invite]').onclick = () => { menu.classList.add('hidden'); window.showFamilyInvite?.(); };
    menu.querySelector('[data-signout]').onclick = () => { menu.classList.add('hidden'); window.MorajaatnaCloudSignOut(); };
  };
  async function boot() {
    if (!Cloud?.configured) { cloudStatus = 'unconfigured'; render(); document.getElementById('cloudInstructions')?.addEventListener('click', () => window.open('./إعداد-المزامنة.md', '_blank')); return; }
    try {
      const { data, error } = await Cloud.session(); if (error) throw error;
      window.MorajaatnaSession.user = data.session?.user || null;
      cloudStatus = window.MorajaatnaSession.user ? 'loading' : 'auth'; render();
      if (window.MorajaatnaSession.user) await resolveUser();
      Cloud.onAuthChange((_event, session) => {
        const next = session?.user || null;
        if (next?.id !== window.MorajaatnaSession.user?.id) {
          window.MorajaatnaSession.user = next; cloudStatus = next ? 'loading' : 'auth'; render();
          if (next) resolveUser();
        }
      });
    } catch (e) { cloudStatus = 'auth'; render(); toast('تعذر الاتصال: ' + e.message); }
  }
  boot();
})();
