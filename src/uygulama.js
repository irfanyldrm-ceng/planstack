/* Yalnızca kendi site ve Android sürümünde çalışan ekler: bildirimler, geri tuşu, durum çubuğu, çıkış.
   Bu dosya hazirla.mjs ile index.html içindeki UYGULAMA işaretinin yerine konur; oradaki work, tasks, put gibi işlevleri kullanır. */
const CAP = window.capacitorExports, TEL = !!CAP?.Capacitor.isNativePlatform();
const LN = window.capacitorLocalNotifications?.LocalNotifications, CIHAZ = TEL && CAP.registerPlugin('Cihaz'), DENEME = 9998, UYG = window.capacitorApp?.App;

/* ---- Bildirim ayarları (her telefonda ayrı) ---- */
let bl = { acik: true, sabah: '08:30', aksam: '21:00', once: 10, sabit: false };
try { bl = { ...bl, ...JSON.parse(localStorage.getItem('plan-bildirim')) }; } catch {}
const blYaz = () => { try { localStorage.setItem('plan-bildirim', JSON.stringify(bl)); } catch {} };

const an = (d, saat) => { const t = dt(d), [h, m] = saat.split(':').map(Number); t.setHours(h, m, 0, 0); return t; };
const say = (l) => l.length > 4 ? l.slice(0, 4).join(', ') + ' ve ' + (l.length - 4) + ' iş daha' : l.join(', ');

/* Önümüzdeki 30 günün bildirimleri. Geçmiş saatler ve boş günler atlanır. */
const bildirimPlani = (simdi = new Date()) => {
  const r = [], ekle = (at, title, body) => { if (at > simdi) r.push({ at, title, body }); };
  for (let i = 0; i < 30; i++) {
    const d = add(today(), i);
    const isler = sirali(d).filter((o) => !o.done && !(o.t.type === 'Sınav' && o.t.due === d));
    const son = tasks().filter((t) => !t.done && t.due), ad = (t) => t.type === 'Sınav' ? sAd(t) : (top(t) ? top(t).name + ' ' : '') + t.title;
    if (isler.length) {
      ekle(an(d, bl.sabah), isler.length === 1 ? 'Bugün 1 iş var' : `Bugün ${isler.length} iş var`, say(isler.map((o) => (o.from ? o.from + ' ' : '') + adi(o.t))));
      ekle(an(d, bl.aksam), isler.length === 1 ? 'Bugünden 1 iş kaldı' : `Bugünden ${isler.length} iş kaldı`, say(isler.map((o) => adi(o.t))));
    }
    for (const t of son) {
      const n = diff(d, t.due), sinav = t.type === 'Sınav';
      if ((sinav ? [7, 3, 1, 0] : [3, 1, 0]).includes(n)) {
        const saatli = t.dueTime ? ', saat ' + t.dueTime : '';
        ekle(an(d, bl.sabah), sinav ? (n ? `Sınava ${n} gün: ${ad(t)}` : `Sınav bugün: ${ad(t)}`) : (n ? `Teslime ${n} gün: ${t.title}` : `Son gün: ${t.title}`), fmt(t.due) + saatli);
      }
      if (!n && t.dueTime) ekle(new Date(an(d, t.dueTime) - 2 * 36e5), sinav ? `2 saat sonra sınav: ${ad(t)}` : `Teslime 2 saat: ${t.title}`, 'Saat ' + t.dueTime);
    }
    for (const o of isler) if (o.from) ekle(new Date(an(d, o.from) - bl.once * 6e4), `${bl.once} dakika sonra: ${adi(o.t)}`, saat(o) + ', ' + (sub(o.t) || 'bağımsız'));
  }
  return r.sort((a, b) => a.at - b.at).slice(0, 200);
};

/* Sabit bildirimin gün gün listesi: o gün yapılmamış çalışmalar ve o gün teslim edilecekler. */
const sabitListe = () => {
  const g = {};
  for (let i = 0; i < 30; i++) {
    const d = add(today(), i), w = sirali(d).filter((o) => !o.done && o.t.due !== d), s = dues(d).filter((t) => !t.done), n = w.length + s.length;
    if (n) g[d] = { baslik: `Bugün ${n} iş kaldı`, isler: [...s.map((t) => (t.type === 'Sınav' ? 'Sınav: ' + sAd(t) : 'Son gün: ' + t.title) + (t.dueTime ? ', ' + t.dueTime : '')), ...w.map((o) => (o.from ? o.from + ' ' : '') + adi(o.t))] };
  }
  return g;
};

/* Ana ekran widget'ının verisi: önümüzdeki 30 günün kalan işleri, sınavlar ve seçili temanın renkleri. */
const widgetVeri = () => {
  const gunler = {}, r = getComputedStyle(document.documentElement), k = (x) => r.getPropertyValue(x).trim().replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
  const son = add(today(), 29), ders = (t) => top(t)?.name || '';
  // uygulamadaki kutuların açık tonu: ders renginin %55'i, kalanı beyaz
  const acik = (c) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * .55 + 255 * .45).toString(16).padStart(2, '0')).join('');
  for (let i = 0; i < 30; i++) {
    const d = add(today(), i), w = sirali(d).filter((o) => o.t.due !== d), s = dues(d);
    const isler = [
      ...s.filter((t) => !t.done).map((t) => ({ saat: t.dueTime || '', ad: t.type === 'Sınav' ? sAd(t) : 'Son gün: ' + t.title, ders: t.type === 'Sınav' ? 'Sınav' : ders(t), renk: acik(colr(t)) })),
      ...w.filter((o) => !o.done).map((o) => ({ saat: o.from || '', ad: o.t.type === 'Sınav' ? 'Sınava çalışma' : o.t.title, ders: ders(o.t), renk: acik(colr(o.t)) })),
    ];
    if (w.length + s.length) gunler[d] = { isler, biten: w.length + s.length - isler.length };
  }
  const sinavlari = sinavlar().filter((t) => !t.done && t.due >= today()).map((t) => ({ gun: t.due, saat: t.dueTime || '', ad: sAd(t), renk: colr(t) }));
  return { son, zemin: k('--he'), yazi: k('--on'), soluk: k('--mut'), gunler, sinavlar: sinavlari };
};

let kuruluyor = Promise.resolve(), sonImza = '', sonSabit = '', sonWidget = '', kurZaman = 0;
const kur = () => {
  clearTimeout(kurZaman);
  if (!TEL || !ready) return kuruluyor;
  return kuruluyor = kuruluyor.then(async () => {
    const w = widgetVeri(), wi = JSON.stringify(w);
    if (wi !== sonWidget) { await CIHAZ.widget(w); sonWidget = wi; }
    const izin = (await LN.checkPermissions()).display === 'granted';
    const sabit = { acik: bl.sabit && izin, gunler: bl.sabit && izin ? sabitListe() : {} }, si = JSON.stringify(sabit);
    if (si !== sonSabit) { await CIHAZ.sabit(sabit); sonSabit = si; }
    const plan = bl.acik && izin ? bildirimPlani() : [], imza = JSON.stringify(plan);
    if (imza === sonImza) return;
    const eski = (await LN.getPending()).notifications.filter((n) => n.id < DENEME); // deneme bildirimi iptal edilmesin
    if (eski.length) await LN.cancel({ notifications: eski.map((n) => ({ id: n.id })) });
    if (plan.length) await LN.schedule({ notifications: plan.map((n, i) => ({
      id: i + 1, title: n.title, body: n.body, largeBody: n.body, channelId: 'plan',
      schedule: { at: n.at, allowWhileIdle: true },
    })) });
    sonImza = imza;
  }).catch((e) => console.warn('Bildirimler kurulamadı', e));
};
/* Çıkış yapılınca plan telefonun ana ekranında ve bildirimlerde kalmasın. */
window.telefonTemizle = async () => {
  await PDFLER.temizle().catch(() => {});
  if (!TEL) return;
  clearTimeout(kurZaman);
  await kuruluyor;
  await CIHAZ.widget({});
  await CIHAZ.sabit({ acik: false, gunler: {} });
  const n = (await LN.getPending()).notifications;
  if (n.length) await LN.cancel({ notifications: n.map((x) => ({ id: x.id })) });
};
const degisti = () => { if (!TEL) return; clearTimeout(kurZaman); kurZaman = setTimeout(kur, 700); };

/* ---- Ayarlar sayfasındaki hesap ve bildirim bölümleri ---- */
const bolum = (id, once) => {
  let e = $(id);
  if (!e) { e = document.createElement('section'); e.id = id; $(once).before(e); }
  return e;
};
const dugme = (id, acik, ad, aciklama) => `<button class="sws" id="${id}" role="switch" aria-checked="${acik}"><span>${ad}<small>${aciklama}</small></span><i aria-hidden="true"></i></button>`;

const widgetBolumu = (ekli) => {
  bolum('widget', $('bildirim') ? 'bildirim' : 'tema').innerHTML = `<h2>Ana ekran widget'ı</h2>
    <p class="mut">${ekli ? 'Widget ana ekranında. Boyunu uzatırsan daha çok iş sığar.' : 'Bugün kalan işlerin ve en yakın sınavın telefonunun ana ekranında durur.'}</p>
    ${ekli ? '' : '<div class="row"><button class="pri" id="w-ekle">Ana ekrana ekle</button></div><p class="sm mut" style="margin-top:10px">Pencere açılmazsa ana ekranda boş bir yere basılı tut, Widget\'lar bölümünden PlanStack\'i seç.</p>'}`;
  if ($('w-ekle')) $('w-ekle').onclick = async () => { if (!(await CIHAZ.widgetEkle()).oldu) toast('Ana ekranda boş yere basılı tut, Widget\'lar bölümünden PlanStack\'i seç.'); };
};

const altBolum = async () => {
  if (PLAN.hesap() || PLAN.girilebilir()) {
    const h = bolum('hesap', $('bildirim') ? 'bildirim' : 'tema');
    h.innerHTML = PLAN.hesap()
      ? `<h2>Hesap</h2><p class="mut" style="overflow-wrap:anywhere">${esc(PLAN.hesap())}</p><div class="row"><button id="cikis">Çıkış yap</button></div>`
      : '<h2>Hesap</h2><p class="mut">Giriş yaparsan planın telefonunda ve sitede aynı olur.</p><div class="row"><button class="pri" id="gir">Google ile giriş yap</button></div>';
    if ($('gir')) $('gir').onclick = () => PLAN.girisYap();
    else $('cikis').onclick = async () => {
      const cik = async () => { if (!(await PLAN.cikis())) toast('Önce internete bağlan, gönderilmemiş değişiklik var.'); };
      const { bekleyen, kalan } = await PDFLER.cikisHazirligi();
      if (bekleyen) return toast('Önce internete bağlan, ' + bekleyen + ' dosya henüz yüklenmedi.');
      if (kalan) return toast(kalan + ' dosya yalnızca bu cihazda duruyor, çıkarsan silinir.', 'Yine de çık', cik);
      await cik();
    };
  }
  if (!TEL) return;
  const izin = (await LN.checkPermissions()).display === 'granted', acik = bl.acik && izin, sabit = bl.sabit && izin;
  const { marka, pilSerbest, widget } = await CIHAZ.bilgi().catch(() => ({ marka: '', pilSerbest: true }));
  widgetBolumu(widget);
  const sira = acik ? bildirimPlani()[0] : null, e = bolum('bildirim', 'tema');
  e.innerHTML = `<h2>Bildirimler</h2>
    ${dugme('b-sabit', sabit, 'Günlük işler sabit dursun', 'Bugün kalan işlerin, koyduğun sırayla bildirim panelinin en üstünde durur. Silsen de geri gelir, hepsi bitince kaybolur.')}
    ${dugme('b-ac', acik, 'Hatırlatmalar', 'Sabah özeti, akşam kalanlar, teslim ve sınav uyarıları.')}
    ${acik ? `<p class="sm">${sira ? `Sıradaki: <b>${kis(iso(sira.at))} ${String(sira.at.getHours()).padStart(2, '0')}:${String(sira.at.getMinutes()).padStart(2, '0')}</b>, ${esc(sira.title)}` : 'Önünde kurulu hatırlatma yok. İşlerine gün ya da son tarih ekle.'}</p>
    <div class="f2" style="margin-top:14px;max-width:420px"><label>Sabah özeti<input type="time" id="b-sabah" value="${bl.sabah}"></label><label>Akşam hatırlatması<input type="time" id="b-aksam" value="${bl.aksam}"></label></div>` : ''}
    ${acik || sabit ? `${pilSerbest ? '' : '<div class="row"><span class="red">Pil tasarrufu bildirimleri durdurabilir.</span><button id="b-pil">Kısıtlamayı kaldır</button></div>'}
    ${/xiaomi|redmi|poco/.test(marka) ? '<div class="row"><span class="sm">Uygulama kapalıyken de çalışsın diye PlanStack için otomatik başlatmayı aç.</span><button id="b-oto">Ayarı aç</button></div>' : ''}` : ''}
    ${acik ? '<div class="row"><button id="b-dene">Deneme gönder</button></div>' : ''}`;
  const cevir = (k, simdi) => async () => {
    bl[k] = !simdi;
    if (bl[k] && (await LN.requestPermissions()).display !== 'granted') { toast('Açılan ayardan PlanStack bildirimlerine izin ver.'); CIHAZ.ac({ ne: 'bildirim' }); }
    blYaz(); await kur(); await altBolum(); $('b-' + (k === 'acik' ? 'ac' : k))?.focus({ preventScroll: true });
  };
  $('b-sabit').onclick = cevir('sabit', sabit);
  $('b-ac').onclick = cevir('acik', acik);
  if ($('b-pil')) $('b-pil').onclick = () => CIHAZ.ac({ ne: 'pil' });
  if ($('b-oto')) $('b-oto').onclick = () => CIHAZ.ac({ ne: 'otomatik' });
  if (!acik) return;
  /* Biri hemen, biri zamanlanmış: ilki gelip ikincisi gelmezse telefon arka planda engelliyor demektir. */
  $('b-dene').onclick = async () => {
    try {
      await LN.schedule({ notifications: [
        { id: DENEME, title: '1. deneme: bildirim izni tamam', body: 'Şimdi uygulamadan çık, 15 saniye sonra ikincisi gelecek.', channelId: 'plan' },
        { id: DENEME + 1, title: '2. deneme: hatırlatmalar çalışıyor', body: 'Bildirimler böyle gelecek.', channelId: 'plan', schedule: { at: new Date(Date.now() + 15000), allowWhileIdle: true } },
      ] });
      toast('Biri hemen, biri 15 saniye sonra gelecek.');
    } catch (x) { toast('Gönderilemedi: ' + (x?.message || x)); }
  };
  for (const k of ['sabah', 'aksam']) $('b-' + k).onchange = async (o) => { if (o.target.value) { bl[k] = o.target.value; blYaz(); await kur(); altBolum(); } };
};

/* ---- Telefon davranışları ---- */
let basladi = false;
const cubuk = () => {
  if (!TEL) return;
  const gece = document.documentElement.dataset.t === 'gece', koyuYazi = !gece;
  CAP.SystemBars.setStyle({ style: koyuYazi ? 'LIGHT' : 'DARK', bar: 'StatusBar' }).catch(() => {});
  CAP.SystemBars.setStyle({ style: gece ? 'DARK' : 'LIGHT', bar: 'NavigationBar' }).catch(() => {});
};
new MutationObserver(() => { cubuk(); if (basladi) degisti(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-t'] });

const veriDegisti = async () => {
  if (!basladi) {
    basladi = true;
    cubuk();
    if (TEL) {
      await LN.createChannel({ id: 'plan', name: 'Plan hatırlatmaları', importance: 4, visibility: 1, vibration: true });
      if (bl.acik && (await LN.checkPermissions()).display.startsWith('prompt')) await LN.requestPermissions();
    }
    altBolum();
    PDFLER.esitle();
  }
  degisti();
};

if (TEL) {
  UYG.addListener('backButton', () => {
    if ($('giris')) return UYG.minimizeApp();
    if ($('dlg').open) return kapat();
    if (PDFLER.acikMi()) return PDFLER.kapat();
    if (ui.v !== 'bugun') { ui.v = 'bugun'; render(); scrollTo(0, 0); return; }
    UYG.minimizeApp();
  });
  UYG.addListener('appStateChange', ({ isActive }) => { if (isActive) { sonImza = sonSabit = sonWidget = ''; altBolum(); } if (ready) kur(); });
  LN.addListener('localNotificationActionPerformed', () => { ui.v = 'bugun'; render(); scrollTo(0, 0); });
}
