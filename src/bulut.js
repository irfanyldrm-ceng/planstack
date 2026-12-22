/* Supabase senkronu. ayar.js boşsa uygulama yalnızca cihazda çalışır.
   Değişiklik önce telefona yazılır, sonra buluta gider; internet yokken yapılanlar bağlantı gelince gönderilir. */
window.PLAN = (() => {
  const { url, anahtar } = window.AYAR || {};
  let haber = () => {}, son = '', db = null, uid = '', onbellek = new Map(), bekleyen = new Map(), dinleyen = null;
  let gonderiyor = false, surum = 0;

  const oku = (k) => { try { return new Map(JSON.parse(localStorage.getItem(k)) || []); } catch { return new Map(); } };
  const yaz = () => {
    localStorage.setItem('plan-bulut-' + uid, JSON.stringify([...onbellek]));
    localStorage.setItem('plan-bekleyen-' + uid, JSON.stringify([...bekleyen]));
  };
  const yayinla = () => {
    const m = new Map(onbellek);
    for (const [id, v] of bekleyen) v ? m.set(id, v) : m.delete(id);
    dinleyen?.({ docs: [...m].map(([id, v]) => ({ id, data: () => v })), metadata: { fromCache: false } });
  };

  async function gonder() {
    if (gonderiyor || !bekleyen.size) return;
    gonderiyor = true;
    try {
      while (bekleyen.size) {
        const paket = [...bekleyen];
        const ekle = paket.filter(([, v]) => v).map(([id, data]) => ({ user_id: uid, id, data, updated_at: new Date().toISOString() }));
        const sil = paket.filter(([, v]) => !v).map(([id]) => id);
        if (ekle.length) { const { error } = await db.from('items').upsert(ekle, { onConflict: 'user_id,id' }); if (error) throw error; }
        if (sil.length) { const { error } = await db.from('items').delete().in('id', sil); if (error) throw error; }
        for (const [id, v] of paket) {
          v ? onbellek.set(id, v) : onbellek.delete(id);
          if (bekleyen.get(id) === v) bekleyen.delete(id);
        }
        surum++;
        yaz();
      }
      son = '';
    } catch { son = 'hata'; }
    gonderiyor = false;
    haber();
  }

  async function cek() {
    const s = surum, m = new Map();
    for (let i = 0; ; i += 1000) {
      const { data, error } = await db.from('items').select('id,data').order('id').range(i, i + 999);
      if (error) throw error;
      for (const x of data) m.set(x.id, x.data);
      if (data.length < 1000) break;
    }
    if (s !== surum) return cek(); // çekerken bir şey gönderildi: elimizdeki eski olabilir
    return m;
  }

  let zaman = 0;
  const tazele = () => {
    clearTimeout(zaman);
    zaman = setTimeout(async () => {
      try {
        await gonder();
        onbellek = await cek();
        yaz(); yayinla(); haber();
      } catch { /* çevrimdışı: önbellekteki veri ekranda kalır */ }
    }, 250);
  };

  /* İlk girişte bulut boşsa, bu cihazda hesapsız eklenenler buluta taşınır. */
  async function ilkTasima() {
    const yerel = oku('plan-v1');
    if (!yerel.size || onbellek.size || bekleyen.size) return;
    for (const [id, v] of yerel) bekleyen.set(id, v);
    yaz();
    await gonder();
    if (!bekleyen.size) localStorage.removeItem('plan-v1');
  }

  const girisEkrani = () => new Promise((tamam) => {
    const e = document.createElement('div');
    e.id = 'giris';
    e.innerHTML = `<form><h1 class="m">PlanStack</h1><p>Hesabınla gir, planın her cihazında aynı olsun.</p>
      <label>E-posta<input id="g-e" type="email" autocomplete="username" required></label>
      <label>Şifre<input id="g-s" type="password" autocomplete="current-password" required></label>
      <p id="g-h" role="alert"></p><button class="wh">Giriş yap</button></form>`;
    document.body.append(e);
    e.querySelector('form').addEventListener('submit', async (o) => {
      o.preventDefault();
      o.stopPropagation();
      const b = e.querySelector('button'), h = e.querySelector('#g-h');
      b.disabled = true; h.textContent = '';
      let c;
      try { c = await db.auth.signInWithPassword({ email: e.querySelector('#g-e').value.trim(), password: e.querySelector('#g-s').value }); }
      catch (x) { c = { error: x }; }
      b.disabled = false;
      if (c.error) { h.textContent = c.error.status === 400 ? 'E-posta ya da şifre yanlış.' : 'Bağlanılamadı. İnternetini kontrol edip yeniden dene.'; return; }
      e.remove();
      tamam(c.data.session);
    });
  });

  return {
    durum: () => !db ? 'Veriler yalnızca bu cihazda duruyor.'
      : bekleyen.size ? (navigator.onLine && son !== 'hata' ? 'Kaydediliyor…' : 'Telefona kaydedildi, internet gelince gönderilecek.')
      : 'Kaydedildi. Telefonda ve sitede aynı.',
    hesap: () => !!db,
    async cikis() {
      await gonder();
      if (bekleyen.size) return false; // gönderilmemiş değişiklik varken çıkılırsa kaybolur
      await db.auth.signOut({ scope: 'local' });
      localStorage.removeItem('plan-bulut-' + uid);
      localStorage.removeItem('plan-bekleyen-' + uid);
      location.reload();
      return true;
    },
    async ac(h) {
      haber = h;
      if (!url || !anahtar) return null;
      db = window.supabase.createClient(url, anahtar);
      const oturum = (await db.auth.getSession()).data.session || await girisEkrani();
      uid = oturum.user.id;
      onbellek = oku('plan-bulut-' + uid);
      bekleyen = oku('plan-bekleyen-' + uid);
      return {
        doc: (id) => ({
          set: async (v) => { bekleyen.set(id, JSON.parse(JSON.stringify(v))); surum++; yaz(); gonder(); },
          delete: async () => { bekleyen.set(id, null); surum++; yaz(); gonder(); },
        }),
        onSnapshot(f) {
          dinleyen = f;
          if (onbellek.size || bekleyen.size) yayinla();
          (async () => {
            try { await gonder(); onbellek = await cek(); await ilkTasima(); yaz(); } catch { /* çevrimdışı */ }
            yayinla(); haber();
          })();
          db.channel('items').on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, tazele).subscribe();
          document.addEventListener('visibilitychange', () => { if (!document.hidden) tazele(); });
          window.addEventListener('online', tazele);
          setInterval(() => { if (!document.hidden) tazele(); }, 60000);
        },
      };
    },
  };
})();
