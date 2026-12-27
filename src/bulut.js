/* Supabase senkronu. ayar.js boşsa uygulama yalnızca cihazda çalışır.
   Değişiklik önce telefona yazılır, sonra buluta gider; internet yokken yapılanlar bağlantı gelince gönderilir. */
window.PLAN = (() => {
  const { url, anahtar } = window.AYAR || {};
  let haber = () => {}, son = '', db = null, uid = '', eposta = '', onbellek = new Map(), bekleyen = new Map(), dinleyen = null;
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

  /* ---- Google ile giriş ----
     Google, uygulama içindeki pencereden girişe izin vermez. Telefonda tarayıcı açılır, dönüş DONUS adresiyle uygulamaya gelir. */
  const DONUS = 'com.irfanyildirim.planstack://giris';
  const TEL = !!window.capacitorExports?.Capacitor.isNativePlatform();
  const App = window.capacitorApp?.App, Tarayici = window.capacitorBrowser?.Browser;
  const HATA = 'Giriş tamamlanamadı. Yeniden dene.';

  const googleAc = async () => {
    const { data, error } = await db.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: TEL ? DONUS : location.origin + location.pathname, skipBrowserRedirect: TEL, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw error;
    if (TEL) await Tarayici.open({ url: data.url });
  };

  /* Dönüş adresindeki tek kullanımlık kodu oturuma çevirir. */
  const donusuIsle = async (adres) => {
    if (!adres?.startsWith(DONUS)) return null;
    const kod = new URL(adres).searchParams.get('code');
    Tarayici.close().catch(() => {});
    if (!kod) throw new Error('kod yok');
    const { data, error } = await db.auth.exchangeCodeForSession(kod);
    if (error) throw error;
    return data.session;
  };

  const izinliMi = async () => { const { data, error } = await db.rpc('izinli'); if (error) throw error; return data; };

  const girisEkrani = (ilkHata) => new Promise((tamam) => {
    const e = document.createElement('div');
    e.id = 'giris';
    e.innerHTML = `<form><h1 class="m">PlanStack</h1><p>Google hesabınla gir, planın telefonunda ve bilgisayarında aynı olsun.</p>
      <button class="wh" id="g-g">Google ile giriş yap</button>
      <button type="button" class="gh" id="g-y">Şimdilik hesapsız kullan</button><p id="g-h" role="alert"></p></form>`;
    document.body.append(e);
    const h = e.querySelector('#g-h'), b = e.querySelector('#g-g');
    h.textContent = ilkHata || '';
    let dinleyici;
    const bitir = (o) => { dinleyici?.then((d) => d.remove()); e.remove(); tamam(o); };
    if (TEL) dinleyici = App.addListener('appUrlOpen', async ({ url: u }) => {
      try { const o = await donusuIsle(u); if (o) bitir(o); } catch { h.textContent = HATA; }
    });
    e.querySelector('form').addEventListener('submit', async (o) => {
      o.preventDefault(); o.stopPropagation();
      b.disabled = true; h.textContent = '';
      try { await googleAc(); } catch { h.textContent = 'Bağlanılamadı. İnternetini kontrol edip yeniden dene.'; }
      b.disabled = false;
    });
    e.querySelector('#g-y').onclick = () => { localStorage.setItem('plan-hesapsiz', '1'); bitir(null); };
  });

  async function oturumAc() {
    let hata = '', o = (await db.auth.getSession()).data.session;
    const q = new URLSearchParams(location.search);
    if (q.has('error') || q.has('code')) { if (!o) hata = HATA; history.replaceState(null, '', location.pathname + location.hash); }
    if (!o && TEL) try { o = await donusuIsle((await App.getLaunchUrl())?.url); } catch { /* eski dönüş adresi */ }
    if (!o && !hata && localStorage.getItem('plan-hesapsiz')) return null;
    for (;;) {
      if (!o) o = await girisEkrani(hata);
      if (!o) return null;
      try {
        if (await izinliMi() === false) { await db.auth.signOut({ scope: 'local' }); hata = o.user.email + ' davetli değil. Başka hesapla dene.'; o = null; continue; }
      } catch { /* çevrimdışı: kaydedilmiş oturumla devam */ }
      return o;
    }
  }

  return {
    durum: () => !uid ? 'Veriler yalnızca bu cihazda duruyor.'
      : bekleyen.size ? (navigator.onLine && son !== 'hata' ? 'Kaydediliyor…' : 'Telefona kaydedildi, internet gelince gönderilecek.')
      : 'Kaydedildi. Telefonda ve sitede aynı.',
    hesap: () => eposta,
    /* PDF ve ders dosyaları: herkes yalnızca kendi klasörüne erişir (supabase.sql). */
    dosya: {
      hazir: () => !!uid,
      async yukle(id, veri, uz = 'pdf', tur = 'application/pdf') { const { error } = await db.storage.from('pdf').upload(`${uid}/${id}.${uz}`, new Blob([veri], { type: tur }), { contentType: tur, upsert: true }); if (error) throw error; },
      async indir(id, uz = 'pdf') { const { data, error } = await db.storage.from('pdf').download(`${uid}/${id}.${uz}`); if (error) throw error; return data.arrayBuffer(); },
      async sil(id, uz = 'pdf') { const { error } = await db.storage.from('pdf').remove([`${uid}/${id}.${uz}`]); if (error) throw error; },
    },
    girilebilir: () => !!db && !uid,
    girisYap() { localStorage.removeItem('plan-hesapsiz'); location.reload(); },
    async cikis() {
      await gonder();
      if (bekleyen.size) return false; // gönderilmemiş değişiklik varken çıkılırsa kaybolur
      await window.telefonTemizle?.().catch(() => {});
      await db.auth.signOut({ scope: 'local' });
      localStorage.removeItem('plan-bulut-' + uid);
      localStorage.removeItem('plan-bekleyen-' + uid);
      location.reload();
      return true;
    },
    async ac(h) {
      haber = h;
      if (!url || !anahtar) return null;
      db = window.supabase.createClient(url, anahtar, { auth: { flowType: 'pkce' } });
      const oturum = await oturumAc();
      if (!oturum) return null;
      uid = oturum.user.id;
      eposta = oturum.user.email || 'Hesap';
      localStorage.removeItem('plan-hesapsiz');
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
