/* PDF'ler ve ders dosyaları: yükleme, adlandırma, saklama ve görüntüleme. hazirla.mjs bu dosyayı da index.html içine koyar.
   Her PDF bir konu kaydıdır: {kind:'unit', name, pdf:{ad, boyut, sayfa, son}}. Derse ya da projeye konan diğer dosyalar
   {kind:'dosya', topicId, name, dosya:{ad, boyut, uz, tur}} kaydıdır; PDF ise pdf alanı da olur. Dosyanın kendisi bu cihazda IndexedDB'de,
   giriş yapılmışsa ayrıca Supabase'deki özel "pdf" alanında durur. */
PDFLER = (() => {
  const SINIR = 50 * 1024 * 1024;

  /* ---- Cihazdaki dosyalar ---- */
  let depo;
  const ac = () => depo ??= new Promise((tamam, hata) => {
    const r = indexedDB.open('planstack-pdf', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('dosya');
    r.onsuccess = () => tamam(r.result);
    r.onerror = () => { depo = null; hata(r.error); };
  });
  const is = async (kip, f) => {
    const db = await ac();
    return new Promise((tamam, hata) => {
      const t = db.transaction('dosya', kip), r = f(t.objectStore('dosya'));
      t.oncomplete = () => tamam(r.result);
      t.onerror = t.onabort = () => hata(t.error);
    });
  };
  const oku = (id) => is('readonly', (s) => s.get(id)), yaz = (id, veri) => is('readwrite', (s) => s.put(veri, id)), sil = (id) => is('readwrite', (s) => s.delete(id));

  /* ---- Bulutla eşitleme sırası: y = yüklenecekler, s = silinecekler (silinme zamanı), d = bulutta yer olmadığı için cihazda kalanlar ---- */
  let sira = { y: [], s: {}, d: [] }, calisiyor = null;
  try { sira = { ...sira, ...JSON.parse(localStorage.getItem('plan-pdf-sira')) }; } catch {}
  const siraYaz = () => { try { localStorage.setItem('plan-pdf-sira', JSON.stringify(sira)); } catch {} };
  const uzanti = (v) => v?.kind === 'dosya' ? v.dosya.uz : 'pdf';
  const cikar = (id) => { sira.y = sira.y.filter((x) => x !== id); siraYaz(); };
  const bulut = () => window.PLAN?.dosya, hazir = () => ready && !!bulut()?.hazir();

  const esitle = (hemen) => calisiyor ??= (async () => {
    try {
      if (!ready) return;
      for (const [id, k] of Object.entries(sira.s)) {
        const [an, uz] = Array.isArray(k) ? k : [k, 'pdf'];
        if (!hemen && Date.now() - an < 60000) continue; // "Geri al" için bekle
        if (!M.has(id)) { if (hazir()) await bulut().sil(id, uz); await sil(id); cikar(id); }
        delete sira.s[id];
        siraYaz();
      }
      if (!hazir()) return;
      for (const id of [...sira.y]) {
        const veri = M.has(id) && await oku(id);
        if (veri) try { await bulut().yukle(id, veri, uzanti(M.get(id)), M.get(id).dosya?.tur); } catch (x) {
          if (!/row-level|security|exceeded|quota|403|413/i.test(x?.message + ' ' + x?.statusCode)) throw x;
          sira.d = [...new Set([...sira.d, id])];
          toast('Bulutta dosya alanın doldu. “' + M.get(id).name + '” yalnızca bu cihazda duruyor.');
        }
        cikar(id);
        soft();
      }
    } catch (x) { console.info('PDF eşitleme sonraya kaldı', x); }
  })().finally(() => { calisiyor = null; });
  setInterval(esitle, 30000);
  addEventListener('online', () => esitle());

  /* ---- pdf.js ---- */
  let kitap;
  const kitaplik = () => kitap ??= import('./pdfjs/pdf.min.mjs').then((k) => { k.GlobalWorkerOptions.workerSrc = 'pdfjs/pdf.worker.min.mjs'; return k; }).catch((x) => { kitap = null; throw x; });
  const belgeAc = async (veri) => {
    const k = await kitaplik(), kok = new URL('pdfjs/', location.href).href;
    return k.getDocument({ data: new Uint8Array(veri.slice(0)), standardFontDataUrl: kok + 'yazi/', wasmUrl: kok + 'wasm/', isEvalSupported: false }).promise;
  };

  /* İlk sayfadaki en büyük yazı çoğu slaytta konu başlığıdır; ad önerisi olarak gösterilir. */
  const baslikBul = async (belge) => {
    try {
      const { items } = await (await belge.getPage(1)).getTextContent();
      const l = items.map((x) => ({ s: x.str, b: Math.hypot(x.transform[2], x.transform[3]) })), harf = /\p{L}{2,}/u;
      const en = Math.max(0, ...l.filter((x) => harf.test(x.s)).map((x) => x.b));
      return en ? l.filter((x) => x.b >= en * .92).map((x) => x.s).join(' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    } catch { return ''; }
  };

  /* ---- Yükleme ---- */
  const dosyaSec = (cok, her) => new Promise((tamam) => {
    const i = document.createElement('input');
    i.type = 'file'; if (!her) i.accept = 'application/pdf,.pdf'; i.multiple = cok; i.id = 'pdf-sec'; i.hidden = true;
    i.onchange = () => { tamam([...i.files]); i.remove(); };
    i.oncancel = () => { tamam([]); i.remove(); };
    $('pdf-sec')?.remove();
    document.body.append(i);
    i.click();
  });
  const temizAd = (s) => s.replace(/\.pdf$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'PDF';

  const oku1 = async (dosya) => {
    if (dosya.size > SINIR) throw '50 MB sınırını aşıyor';
    const veri = await dosya.arrayBuffer();
    let belge;
    try { belge = await belgeAc(veri); } catch (x) { throw x?.name === 'PasswordException' ? 'şifreli' : 'açılamadı'; }
    const r = { veri, sayfa: belge.numPages, oneri: await baslikBul(belge), ad: temizAd(dosya.name), boyut: dosya.size };
    belge.destroy?.();
    return r;
  };

  /* Seçilen PDF'leri derse konu olarak ekler, sonra adlarını sorar. taslak: açık olan iş penceresi. */
  const ekle = async (dersId, taslak) => {
    const dosyalar = await dosyaSec(true);
    if (!dosyalar.length) return;
    toast(dosyalar.length === 1 ? 'PDF ekleniyor…' : dosyalar.length + ' PDF ekleniyor…');
    const kayit = [], l = [], olmadi = [];
    for (const [i, d] of dosyalar.entries()) {
      try {
        const r = await oku1(d), id = uid();
        await yaz(id, r.veri);
        kayit.push([id, { id, kind: 'unit', topicId: dersId, name: r.ad, done: false, ord: Date.now() + i, pdf: { ad: d.name.slice(0, 200), boyut: r.boyut, sayfa: r.sayfa, son: 1 } }]);
        l.push({ id, name: r.ad, oneri: r.oneri.toLocaleLowerCase('tr') === r.ad.toLocaleLowerCase('tr') ? '' : r.oneri });
      } catch (x) { olmadi.push(`${d.name}: ${typeof x === 'string' ? x : 'cihaza kaydedilemedi, yer kalmamış olabilir'}`); }
    }
    $('toast').hidden = true;
    const not = olmadi.length ? 'Eklenemedi. ' + olmadi.join('; ') : '';
    if (!l.length) return toast(not);
    navigator.storage?.persist?.().catch(() => {});
    sira.y.push(...l.map((x) => x.id)); siraYaz();
    put([...kayit, ...(taslak ? sEkle(taslak.x, l.map((x) => x.id)) : [])]);
    esitle();
    if (taslak) taslak.x.unitIds = [...(taslak.x.unitIds || []), ...l.map((x) => x.id)];
    ui.D = { x: { kind: 'pdfad', l, not }, geri: taslak || null };
    ui.D.ilk = JSON.stringify(ui.D.x);
    dlg();
  };

  /* ---- Ders dosyaları: sunum, rapor, kod, arşiv ---- */
  const dosyaEkle = async (ustId, isId = '') => {
    const l = await dosyaSec(true, true), kayit = [], olmadi = [];
    if (!l.length) return;
    toast(l.length === 1 ? 'Dosya ekleniyor…' : l.length + ' dosya ekleniyor…');
    for (const [i, d] of l.entries()) {
      try {
        if (d.size > SINIR) throw '50 MB sınırını aşıyor';
        if (!d.size) throw 'dosya boş';
        const id = uid(), uz = (/\.([a-z0-9]{1,8})$/i.exec(d.name)?.[1] || 'bin').toLowerCase(), veri = await d.arrayBuffer();
        const v = { id, kind: 'dosya', topicId: ustId, isId, name: d.name.replace(/\.[a-z0-9]{1,8}$/i, '').replace(/_+/g, ' ').trim().slice(0, 120) || 'Dosya', ord: Date.now() + i, dosya: { ad: d.name.slice(0, 200), boyut: d.size, uz, tur: (d.type || 'application/octet-stream').slice(0, 120) } };
        if (uz === 'pdf') try { const b = await belgeAc(veri); v.pdf = { ad: v.dosya.ad, boyut: d.size, sayfa: b.numPages, son: 1 }; b.destroy?.(); } catch { /* uygulamada açılamayan PDF başka uygulamayla açılır */ }
        await yaz(id, veri);
        kayit.push([id, v]);
      } catch (x) { olmadi.push(`${d.name}: ${typeof x === 'string' ? x : 'cihaza kaydedilemedi, yer kalmamış olabilir'}`); }
    }
    $('toast').hidden = true;
    if (kayit.length) {
      navigator.storage?.persist?.().catch(() => {});
      sira.y.push(...kayit.map((x) => x[0])); siraYaz();
      put(kayit);
      esitle();
    }
    if (olmadi.length) toast('Eklenemedi. ' + olmadi.join('; '));
  };
  const getir = async (id) => {
    let veri = await oku(id).catch(() => null);
    if (veri) return veri;
    if (!hazir()) throw 'Bu dosya bu cihazda yok. Yüklediğin hesapla giriş yaparsan açılır.';
    toast('Dosya indiriliyor…');
    try { veri = await bulut().indir(id, uzanti(M.get(id))); } catch (x) { throw navigator.onLine === false || /fetch|network/i.test(x?.message) ? 'Bu dosya henüz bu cihaza inmemiş. İnternete bağlanınca aç.' : 'Dosya bulutta bulunamadı. Yüklediğin cihazda PlanStack\'i internete bağlıyken aç.'; }
    await yaz(id, veri).catch(() => {});
    return veri;
  };
  /* Telefonda dosyayı açabilen uygulamaya verir, sitede indirir. */
  const dosyaAc = async (id) => {
    const v = M.get(id);
    if (!v) return;
    if (v.pdf) return goruntule(id);
    try {
      const veri = new Uint8Array(await getir(id)), ad = v.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.' + v.dosya.uz;
      if (TEL) {
        const PARCA = 786432; // 3'ün katı: parçalar ayrı ayrı çözülebilir
        for (let i = 0; i < veri.length; i += PARCA) {
          const p = veri.subarray(i, i + PARCA);
          let s = '';
          for (let k = 0; k < p.length; k += 32768) s += String.fromCharCode(...p.subarray(k, k + 32768));
          await CIHAZ.dosyaParca({ ad, veri: btoa(s), ilk: !i });
        }
        $('toast').hidden = true;
        if (!(await CIHAZ.dosyaAc({ ad, tur: v.dosya.tur })).oldu) toast('Telefonunda bu dosyayı açacak uygulama yok.');
      } else {
        const a = document.createElement('a'), u = URL.createObjectURL(new Blob([veri], { type: 'application/octet-stream' }));
        a.href = u; a.download = ad; a.click();
        setTimeout(() => URL.revokeObjectURL(u), 60000);
        toast(ad + ' indirildi.');
      }
    } catch (x) { toast(typeof x === 'string' ? x : 'Dosya açılamadı.'); }
  };
  const mb = (b) => b < 104858 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' MB';
  const bekler = (id) => sira.y.includes(id) && hazir() ? (navigator.onLine ? 'yükleniyor' : 'internet gelince yüklenecek') : sira.d.includes(id) ? 'yalnızca bu cihazda' : '';
  const liste = (l, isli) => l.map((v) => `<div class="li"><button type="button" class="op" data-a="dac" data-id="${v.id}">${esc(v.name)}<span>${esc([isli && M.get(v.isId)?.title, v.dosya.uz.toUpperCase(), mb(v.dosya.boyut), bekler(v.id)].filter(Boolean).join(', '))}</span></button><button type="button" class="hap" data-a="eunit" data-id="${v.id}" aria-label="${esc(v.name)} dosyasını düzenle">Düzenle</button></div>`).join('');
  const kutu = (p, l) => `${liste(l, true) || '<p class="mut" style="padding:6px 0">Sunum, rapor, kod: bu derse ait her dosyayı burada sakla.</p>'}<button class="pyk" id="dy-${p.id}" data-a="dyukle" data-id="${p.id}">Dosya ekle</button>`;

  /* ---- Görüntüleyici ---- */
  let g = null; // açık belge: {id, belge, sayfa, olcek, kutular, izle}
  const el = (id) => g.kok.querySelector('#' + id);
  const disi = () => [$('head'), $('main'), $('ayar'), $('stat')];
  /* Ekranda birden çok sayfa görünebilir: üstteki sayfa sayılır. Sayfa numarasıyla gidildiyse kaydırılana kadar o sayfa kalır. */
  const simdiki = () => {
    const l = el('ok-l'), son = g.kutular.length;
    if (g.hedef && Math.abs(l.scrollTop - g.hy) < 4) return g.hedef;
    g.hedef = 0;
    if (l.scrollTop > 4 && l.scrollTop + l.clientHeight >= l.scrollHeight - 4) return son;
    return g.kutular.findIndex((k) => k.offsetTop + k.offsetHeight * .6 > l.scrollTop) + 1 || son;
  };
  const goster = () => { const n = simdiki(); if (n !== g.sayfa) g.sayfa = n; if (document.activeElement !== el('ok-n')) el('ok-n').value = n; el('ok-g').disabled = n < 2; el('ok-i').disabled = n >= g.belge.numPages; };
  const git_ = (n) => { const l = el('ok-l'); n = Math.min(g.kutular.length, Math.max(1, n || 1)); l.scrollTop = g.kutular[n - 1].offsetTop - 8; g.hedef = n; g.hy = l.scrollTop; goster(); };

  const cizSayfa = async (k) => {
    const o = g, en = Math.round(k.clientWidth * Math.min(devicePixelRatio || 1, 3));
    if (k.en === en) return;
    k.en = en;
    k.is?.cancel();
    try {
      const s = await o.belge.getPage(+k.dataset.n), v1 = s.getViewport({ scale: 1 });
      if (g !== o || k.en !== en) return;
      k.style.aspectRatio = v1.width + '/' + v1.height;
      const sinir = Math.min(en / v1.width, Math.sqrt(16e6 / (v1.width * v1.height))), v = s.getViewport({ scale: sinir }), c = document.createElement('canvas');
      c.width = Math.floor(v.width); c.height = Math.floor(v.height);
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', k.dataset.n + '. sayfa');
      k.is = s.render({ canvas: c, viewport: v });
      await k.is.promise;
      if (g === o && k.en === en) k.replaceChildren(c);
    } catch (x) { if (x?.name !== 'RenderingCancelledException') { console.warn('Sayfa çizilemedi', x); k.en = 0; } }
  };
  const birak = (k) => { k.is?.cancel(); k.en = 0; const c = k.firstChild; if (c) { c.width = 0; k.replaceChildren(); } };

  /* Yakınlaştırırken ekranda tutulan nokta (x, y) yerinde kalır. */
  const olcekle = (yeni, x, y) => {
    const l = el('ok-l');
    yeni = Math.min(5, Math.max(1, yeni));
    x ??= l.clientWidth / 2; y ??= l.clientHeight / 2;
    const n = g.kutular.findLast((k) => k.offsetTop <= l.scrollTop + y) || g.kutular[0];
    const a = (l.scrollTop + y - n.offsetTop) / n.offsetHeight, b = (l.scrollLeft + x - n.offsetLeft) / n.offsetWidth;
    g.olcek = yeni;
    el('ok-s').style.width = yeni * 100 + '%';
    l.scrollTop = n.offsetTop + a * n.offsetHeight - y;
    l.scrollLeft = n.offsetLeft + b * n.offsetWidth - x;
    if (g.hedef) g.hy = l.scrollTop;
    el('ok-k').disabled = yeni <= 1; el('ok-b').disabled = yeni >= 5;
    clearTimeout(g.zaman);
    g.zaman = setTimeout(() => { if (g) for (const k of g.kutular) if (k.gor) cizSayfa(k); }, 160);
  };
  const parmak = (l) => {
    let p = null, son = 0;
    const olc = (e) => { const [a, b] = e.touches, q = l.getBoundingClientRect(); return { u: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2 - q.left, y: (a.clientY + b.clientY) / 2 - q.top }; };
    l.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) { p = { ...olc(e), o: g.olcek }; son = 0; return; }
      const t = e.touches[0], an = e.timeStamp;
      if (an - son < 300) { const q = l.getBoundingClientRect(); e.preventDefault(); olcekle(g.olcek > 1.2 ? 1 : 2.2, t.clientX - q.left, t.clientY - q.top); son = 0; } else son = an;
    }, { passive: false });
    l.addEventListener('touchmove', (e) => { if (!p || e.touches.length !== 2) { son = 0; return; } e.preventDefault(); const m = olc(e); olcekle(p.o * m.u / p.u, m.x, m.y); }, { passive: false });
    l.addEventListener('touchend', (e) => { if (e.touches.length < 2) p = null; });
    l.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); const q = l.getBoundingClientRect(); olcekle(g.olcek * Math.exp(-e.deltaY / 300), e.clientX - q.left, e.clientY - q.top); }, { passive: false });
  };

  const kaldigim = () => { const u = g?.belge && M.get(g.id); if (u && u.pdf.son !== g.sayfa) upd(u.id, (x) => { x.pdf.son = g.sayfa; }); };
  const sinavim = () => { const e = M.get(g.sid); return e && (e.unitIds || []).includes(g.id) ? e : null; };
  const bittiYaz = () => { const b = el('ok-t'); b.hidden = M.get(g.id)?.kind === 'dosya'; const d = kBit(M.get(g.id) || {}, sinavim()); b.textContent = d ? 'Bitti ✓' : 'Bitirdim'; b.setAttribute('aria-pressed', d); };
  const kapa = () => {
    if (!g) return;
    kaldigim();
    const o = g;
    g = null;
    clearTimeout(o.zaman); o.izle?.disconnect(); o.boyut?.disconnect(); o.kok.remove(); o.belge?.destroy?.();
    for (const e of disi()) e.inert = false;
    document.documentElement.style.overflow = '';
    render();
  };
  const kapatOkuyucu = () => { if (g?.gecmis) history.back(); else kapa(); };
  addEventListener('popstate', () => kapa());
  document.addEventListener('visibilitychange', () => { if (document.hidden) kaldigim(); });
  document.addEventListener('keydown', (e) => {
    if (!g || $('dlg').open) return;
    if (e.key === 'Escape') return kapatOkuyucu();
    if (!g.belge || e.target.id === 'ok-n') return;
    if (e.key === 'ArrowRight') git_(simdiki() + 1); else if (e.key === 'ArrowLeft') git_(simdiki() - 1); else if (e.key === '+') olcekle(g.olcek * 1.3); else if (e.key === '-') olcekle(g.olcek / 1.3);
  });

  const goruntule = async (id, sid) => { // sid: hangi sınava çalışırken açıldı
    const u = M.get(id);
    if (!u?.pdf) return;
    kapa();
    if ($('dlg').open) $('dlg').close();
    const kok = document.createElement('div');
    kok.id = 'okuyucu'; kok.setAttribute('role', 'dialog'); kok.setAttribute('aria-modal', 'true'); kok.setAttribute('aria-label', u.name);
    kok.innerHTML = `<div class="ok-u"><button id="ok-x" aria-label="PDF'i kapat">‹</button><b>${esc(u.name)}</b><button id="ok-t" class="pri"></button></div>
      <div id="ok-l" tabindex="0"><p id="ok-m" role="status">Açılıyor…</p><div id="ok-s"></div></div>
      <div class="ok-a" hidden><button id="ok-g" aria-label="Önceki sayfa">‹</button><label><input id="ok-n" inputmode="numeric" aria-label="Sayfa numarası"><span></span></label><button id="ok-i" aria-label="Sonraki sayfa">›</button><button id="ok-k" aria-label="Uzaklaştır">−</button><button id="ok-b" aria-label="Yakınlaştır">+</button></div>`;
    document.body.append(kok);
    for (const e of disi()) e.inert = true;
    document.documentElement.style.overflow = 'hidden';
    const o = g = { id, sid, kok, olcek: 1, sayfa: u.pdf.son || 1, kutular: [], gecmis: !TEL };
    if (o.gecmis) history.pushState({ pdf: 1 }, '');
    el('ok-x').onclick = kapatOkuyucu;
    el('ok-x').focus();
    bittiYaz();
    el('ok-t').onclick = () => { const e = sinavim(); konu([id], e, !kBit(M.get(id), e)); bittiYaz(); };
    let veri = null;
    const de = (m) => { if (g === o) el('ok-m').textContent = m; };
    try {
      veri = await oku(id).catch(() => null);
      if (!veri) {
        if (!hazir()) return de('Bu PDF bu cihazda yok. Yüklediğin hesapla giriş yaparsan açılır.');
        de('PDF indiriliyor…');
        veri = await bulut().indir(id, 'pdf');
        await yaz(id, veri).catch(() => {}); // yer yoksa bir dahaki sefere yeniden iner
      }
    } catch (x) { return de(navigator.onLine === false || /fetch|network/i.test(x?.message) ? 'Bu PDF henüz bu cihaza inmemiş. İnternete bağlanınca aç.' : 'PDF bulutta bulunamadı. Yüklediğin cihazda PlanStack\'i internete bağlıyken aç, yükleme tamamlansın.'); }
    if (g !== o) return;
    try { o.belge = await belgeAc(veri); } catch { return de('Bu PDF açılamadı.'); }
    if (g !== o) return o.belge.destroy?.();
    const v = (await o.belge.getPage(1)).getViewport({ scale: 1 }), s = el('ok-s'), l = el('ok-l');
    if (g !== o) return;
    el('ok-m').remove();
    kok.querySelector('.ok-a').hidden = false;
    kok.querySelector('.ok-a span').textContent = '/ ' + o.belge.numPages;
    s.innerHTML = Array.from({ length: o.belge.numPages }, (_, i) => `<div data-n="${i + 1}" style="aspect-ratio:${v.width}/${v.height}"></div>`).join('');
    o.kutular = [...s.children];
    git_(Math.min(o.sayfa, o.belge.numPages));
    o.izle = new IntersectionObserver((x) => { for (const e of x) { e.target.gor = e.isIntersecting; e.isIntersecting ? cizSayfa(e.target) : birak(e.target); } }, { root: l, rootMargin: '80% 0px' });
    for (const k of o.kutular) o.izle.observe(k);
    let en = l.clientWidth;
    o.boyut = new ResizeObserver(() => { if (g !== o || l.clientWidth === en) return; en = l.clientWidth; const n = g.sayfa; git_(n); olcekle(g.olcek); });
    o.boyut.observe(l);
    l.addEventListener('scroll', () => { if (g === o) goster(); }, { passive: true });
    parmak(l);
    el('ok-g').onclick = () => git_(simdiki() - 1);
    el('ok-i').onclick = () => git_(simdiki() + 1);
    el('ok-k').onclick = () => olcekle(g.olcek / 1.4);
    el('ok-b').onclick = () => olcekle(g.olcek * 1.4);
    el('ok-n').onfocus = (e) => e.target.select();
    el('ok-n').onchange = (e) => { const n = parseInt(e.target.value, 10); e.target.blur(); n ? git_(n) : goster(); };
    olcekle(1);
  };

  /* ---- Pencereler ve düğmeler ---- */
  F.pdfad = (D) => `<h2>${D.x.l.length > 1 ? 'PDF adları' : 'PDF adı'}</h2><p class="mut">Konu başlığını yaz, planında bu adla görünsün.</p>${D.x.not ? `<p class="red" style="overflow-wrap:anywhere">${esc(D.x.not)}</p>` : ''}${D.x.l.map((p, i) => `<div style="display:grid;gap:8px"><label>${esc(M.get(p.id)?.pdf?.ad || 'PDF')}<input id="pa-${i}" data-f="l.${i}.name" maxlength="120" value="${esc(p.name)}"></label>${p.oneri && p.oneri !== p.name ? `<div><button type="button" id="po-${i}" data-a="poneri" data-i="${i}" style="text-align:left;overflow-wrap:anywhere">Bunu kullan: ${esc(p.oneri)}</button></div>` : ''}</div>`).join('')}<p class="red" id="err" role="alert"></p><div class="row"><button class="pri">Kaydet</button><button type="button" data-a="pbirak">Böyle kalsın</button></div>`;
  F.pdfsec = (D) => `<h2>Hangi PDF?</h2><div class="ch">${D.x.l.map((id) => M.get(id)).filter(Boolean).map((u) => `<button type="button" data-a="pac" data-id="${u.id}"><span>${esc(u.name)}</span><small>${kBit(u, M.get(D.x.s)) ? 'bitti' : u.pdf.sayfa + ' sayfa'}</small></button>`).join('')}</div><div class="row"><button type="button" data-a="close">Vazgeç</button></div>`;
  const don = () => { const x = ui.D.geri; if (x) { ui.D = x; dlg(); } else { ui.D = null; $('dlg').close(); } };
  Object.assign(A, {
    pac(b) { goruntule(b.dataset.id, b.dataset.s || ui.D?.x.s); },
    psec(b) { const t = M.get(b.dataset.id), s = sinavi(t)?.id, l = uOf(t).filter((u) => u.pdf); l.length > 1 ? open({ kind: 'pdfsec', s, l: l.map((u) => u.id) }) : goruntule(l[0]?.id, s); },
    dac(b) { dosyaAc(b.dataset.id); },
    dyukle(b) { dosyaEkle(b.dataset.id); },
    pyukle(b) { ekle(b.dataset.id); },
    ptaslak() { const D = ui.D, p = top(D.x); if (p) ekle(p.id, D); },
    poneri(b) { const p = ui.D.x.l[b.dataset.i]; p.name = p.oneri; dlg(); $('pa-' + b.dataset.i)?.focus({ preventScroll: true }); },
    pbirak: don,
    async pbagla() { // var olan konuya PDF ekler
      const id = ui.D.x.id, [d] = await dosyaSec(false);
      if (!d) return;
      try {
        const r = await oku1(d);
        await yaz(id, r.veri);
        const pdf = { ad: d.name.slice(0, 200), boyut: r.boyut, sayfa: r.sayfa, son: 1 };
        sira.y.push(id); siraYaz();
        upd(id, (u) => { u.pdf = pdf; });
        if (ui.D?.x.id === id) { ui.D.x.pdf = pdf; dlg(); }
        esitle();
      } catch (x) { toast('Eklenemedi: ' + (typeof x === 'string' ? x : 'cihaza kaydedilemedi')); }
    },
  });

  return {
    isEkle: async (id) => { await dosyaEkle(top(M.get(id))?.id || '', id); if (ui.D?.x.id === id) dlg(); },
    kutu, liste, acikMi: () => !!g, kapat: kapatOkuyucu, esitle,
    bilgi: (u) => [`${u.pdf.sayfa} sayfa PDF`, u.pdf.son > 1 && !u.done ? u.pdf.son + '. sayfada kaldın' : '', bekler(u.id)].filter(Boolean).join(', '),
    silindi(id) { const v = M.get(id); if (v?.pdf || v?.dosya) { sira.s[id] = [Date.now(), uzanti(v)]; siraYaz(); } },
    adKaydet(x) {
      const l = x.l.map((p) => ({ ...p, name: p.name.trim() }));
      if (l.some((p) => !p.name)) return $('err').textContent = 'Her PDF\'e bir ad yaz.';
      don();
      put(l.filter((p) => M.has(p.id) && M.get(p.id).name !== p.name).map((p) => [p.id, { ...M.get(p.id), name: p.name }]));
      if (ui.D) dlg();
    },
    /* Çıkıştan önce: sıradakileri göndermeyi dener. bekleyen = internet bekleyen, kalan = yalnızca bu cihazda duran PDF sayısı. */
    async cikisHazirligi() { await calisiyor; await esitle(true); return { bekleyen: sira.y.length, kalan: sira.d.filter((i) => M.has(i)).length }; },
    async temizle() { sira = { y: [], s: {}, d: [] }; localStorage.removeItem('plan-pdf-sira'); await is('readwrite', (s) => s.clear()); },
  };
})();
