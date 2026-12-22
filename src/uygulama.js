/* Yalnızca kendi site ve Android sürümünde çalışan ekler: bildirimler, geri tuşu, durum çubuğu, çıkış.
   Bu dosya hazirla.mjs ile index.html içindeki UYGULAMA işaretinin yerine konur; oradaki work, tasks, put gibi işlevleri kullanır. */
const CAP = window.capacitorExports, TEL = !!CAP?.Capacitor.isNativePlatform();
const LN = window.capacitorLocalNotifications?.LocalNotifications, CIHAZ = TEL && CAP.registerPlugin('Cihaz'), DENEME = 9998, UYG = window.capacitorApp?.App;

/* ---- Bildirim ayarları (her telefonda ayrı) ---- */
let bl = { acik: true, sabah: '08:30', aksam: '21:00', once: 10 };
try { bl = { ...bl, ...JSON.parse(localStorage.getItem('plan-bildirim')) }; } catch {}
const blYaz = () => { try { localStorage.setItem('plan-bildirim', JSON.stringify(bl)); } catch {} };

const an = (d, saat) => { const t = dt(d), [h, m] = saat.split(':').map(Number); t.setHours(h, m, 0, 0); return t; };
const say = (l) => l.length > 4 ? l.slice(0, 4).join(', ') + ' ve ' + (l.length - 4) + ' iş daha' : l.join(', ');

/* Önümüzdeki 30 günün bildirimleri. Geçmiş saatler ve boş günler atlanır. */
const bildirimPlani = (simdi = new Date()) => {
  const r = [], ekle = (at, title, body) => { if (at > simdi) r.push({ at, title, body }); };
  for (let i = 0; i < 30; i++) {
    const d = add(today(), i);
    const isler = work(d).filter((o) => !o.done && !(o.t.type === 'Sınav' && o.t.due === d));
    const son = tasks().filter((t) => !t.done && t.due), ad = (t) => (top(t) ? top(t).name + ' ' : '') + t.title;
    if (isler.length) {
      ekle(an(d, bl.sabah), isler.length === 1 ? 'Bugün 1 iş var' : `Bugün ${isler.length} iş var`, say(isler.map((o) => (o.from ? o.from + ' ' : '') + o.t.title)));
      ekle(an(d, bl.aksam), isler.length === 1 ? 'Bugünden 1 iş kaldı' : `Bugünden ${isler.length} iş kaldı`, say(isler.map((o) => o.t.title)));
    }
    for (const t of son) {
      const n = diff(d, t.due), sinav = t.type === 'Sınav';
      if ((sinav ? [7, 3, 1, 0] : [3, 1, 0]).includes(n)) {
        const saatli = t.dueTime ? ', saat ' + t.dueTime : '';
        ekle(an(d, bl.sabah), sinav ? (n ? `Sınava ${n} gün: ${ad(t)}` : `Sınav bugün: ${ad(t)}`) : (n ? `Teslime ${n} gün: ${t.title}` : `Son gün: ${t.title}`), fmt(t.due) + saatli);
      }
      if (!n && t.dueTime) ekle(new Date(an(d, t.dueTime) - 2 * 36e5), sinav ? `2 saat sonra sınav: ${ad(t)}` : `Teslime 2 saat: ${t.title}`, 'Saat ' + t.dueTime);
    }
    for (const o of isler) if (o.from) ekle(new Date(an(d, o.from) - bl.once * 6e4), `${bl.once} dakika sonra: ${o.t.title}`, saat(o) + ' · ' + (path(o.t) || 'Bağımsız'));
  }
  return r.sort((a, b) => a.at - b.at).slice(0, 200);
};

let kuruluyor = Promise.resolve(), sonImza = '', kurZaman = 0;
const kur = () => {
  clearTimeout(kurZaman);
  if (!TEL || !ready) return kuruluyor;
  return kuruluyor = kuruluyor.then(async () => {
    const izin = bl.acik && (await LN.checkPermissions()).display === 'granted';
    const plan = izin ? bildirimPlani() : [], imza = JSON.stringify(plan);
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
const degisti = () => { if (!TEL) return; clearTimeout(kurZaman); kurZaman = setTimeout(kur, 1200); };

/* ---- Sayfanın altındaki bölüm ---- */
const altBolum = async () => {
  if (PLAN.girilebilir() && !$('gir')) {
    const b = document.createElement('button');
    b.id = 'gir'; b.className = 'pri'; b.textContent = 'Google ile giriş yap'; b.onclick = () => PLAN.girisYap();
    $('yedek').querySelector('.row').prepend(b);
  }
  if (PLAN.hesap() && !$('cikis')) {
    const p = document.createElement('p');
    p.className = 'sm mut'; p.textContent = PLAN.hesap();
    $('yedek').querySelector('h3').after(p);
    const b = document.createElement('button');
    b.id = 'cikis'; b.textContent = 'Çıkış yap';
    b.onclick = async () => { if (!(await PLAN.cikis())) toast('Önce internete bağlan, gönderilmemiş değişiklik var.'); };
    $('yedek').querySelector('.row').append(b);
  }
  if (!TEL) return;
  let e = $('bildirim');
  if (!e) { e = document.createElement('section'); e.id = 'bildirim'; e.className = 'wrap ek'; $('tema').before(e); }
  const izin = (await LN.checkPermissions()).display === 'granted', acik = bl.acik && izin;
  const { marka, pilSerbest } = await CIHAZ.bilgi().catch(() => ({ marka: '', pilSerbest: true }));
  const sira = acik ? bildirimPlani()[0] : null;
  e.innerHTML = `<h3>Bildirimler</h3><div class="row"><button id="b-ac" aria-pressed="${acik}" class="${acik ? 'pri' : ''}">${acik ? 'Açık' : 'Kapalı, aç'}</button>${acik ? '<button id="b-dene">Deneme gönder</button>' : ''}</div>
    ${acik ? `<p class="sm" style="margin-top:12px">${sira ? `Sıradaki: <b>${kis(iso(sira.at))} ${String(sira.at.getHours()).padStart(2, '0')}:${String(sira.at.getMinutes()).padStart(2, '0')}</b>, ${esc(sira.title)}` : 'Önünde kurulu bildirim yok. İşlerine gün ya da son tarih ekle.'}</p>
    ${pilSerbest ? '' : '<div class="row" style="margin-top:12px"><span class="red">Pil tasarrufu bildirimleri durdurabilir.</span><button id="b-pil">Kısıtlamayı kaldır</button></div>'}
    ${/xiaomi|redmi|poco/.test(marka) ? '<div class="row" style="margin-top:12px"><span class="sm">Uygulama kapalıyken de gelsin diye PlanStack için otomatik başlatmayı aç.</span><button id="b-oto">Ayarı aç</button></div>' : ''}
    <div class="f2" style="margin-top:14px;max-width:420px"><label>Sabah özeti<input type="time" id="b-sabah" value="${bl.sabah}"></label><label>Akşam hatırlatması<input type="time" id="b-aksam" value="${bl.aksam}"></label></div>` : ''}`;
  $('b-ac').onclick = async () => {
    if (acik) bl.acik = false;
    else {
      bl.acik = true;
      if ((await LN.requestPermissions()).display !== 'granted') { toast('Açılan ayardan PlanStack bildirimlerine izin ver.'); CIHAZ.ac({ ne: 'bildirim' }); }
    }
    blYaz(); await kur(); altBolum();
  };
  if (!acik) return;
  if ($('b-pil')) $('b-pil').onclick = () => CIHAZ.ac({ ne: 'pil' });
  if ($('b-oto')) $('b-oto').onclick = () => CIHAZ.ac({ ne: 'otomatik' });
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
const cubuk = () => {
  if (!TEL) return;
  const koyuYazi = ['gunes', 'pembe', 'lavanta', 'gece'].includes(document.documentElement.dataset.t), gece = document.documentElement.dataset.t === 'gece';
  CAP.SystemBars.setStyle({ style: koyuYazi ? 'LIGHT' : 'DARK', bar: 'StatusBar' }).catch(() => {});
  CAP.SystemBars.setStyle({ style: gece ? 'DARK' : 'LIGHT', bar: 'NavigationBar' }).catch(() => {});
};
new MutationObserver(cubuk).observe(document.documentElement, { attributes: true, attributeFilter: ['data-t'] });

let basladi = false;
const veriDegisti = async () => {
  if (!basladi) {
    basladi = true;
    cubuk();
    if (TEL) {
      await LN.createChannel({ id: 'plan', name: 'Plan hatırlatmaları', importance: 4, visibility: 1, vibration: true });
      if (bl.acik && (await LN.checkPermissions()).display.startsWith('prompt')) await LN.requestPermissions();
    }
    altBolum();
  }
  degisti();
};

if (TEL) {
  UYG.addListener('backButton', () => {
    if ($('giris')) return UYG.minimizeApp();
    if ($('dlg').open) return kapat();
    if (ui.v !== 'bugun') { ui.v = 'bugun'; render(); scrollTo(0, 0); return; }
    UYG.minimizeApp();
  });
  UYG.addListener('appStateChange', ({ isActive }) => { if (isActive) { sonImza = ''; altBolum(); } if (ready) kur(); });
  LN.addListener('localNotificationActionPerformed', () => { ui.v = 'bugun'; render(); scrollTo(0, 0); });
}
