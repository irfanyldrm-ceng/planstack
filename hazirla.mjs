// src klasöründeki kaynaklardan www klasörünü üretir. Site ve Android uygulaması aynı www'yi kullanır.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const oku = (d) => readFileSync(new URL(d, import.meta.url), 'utf8');
let s = oku('src/index.html');
const degistir = (a, b) => {
  if (s.split(a).length !== 2) throw new Error('index.html içinde bir kez bulunmalıydı: ' + a);
  s = s.replace(a, () => b);
};

const ayar = oku('src/ayar.js');
if (/['"]sb_secret_|service_role/.test(ayar)) throw new Error('ayar.js içinde gizli anahtar var! Yalnızca sb_publishable_ ile başlayan anahtarı kullan.');

s = s.replace(/<meta name="claude:search"[^>]*>\n?/, '');
s = s.replace(/<title>.*?<\/title>/, '<title>PlanStack</title>\n<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="ikon-192.png"><meta name="theme-color" content="#ffffff">');
s = s.replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis[^>]*>/, '');
degistir('content="width=device-width,initial-scale=1"', 'content="width=device-width,initial-scale=1,viewport-fit=cover"');
degistir("</style>\n<header class=\"head\"", oku('src/ek.css') + "</style>\n<header class=\"head\"");
degistir('/*UYGULAMA*/', oku('src/uygulama.js') + oku('src/pdf.js'));
degistir("$(f)?.focus({preventScroll:true});stat()};", "$(f)?.focus({preventScroll:true});stat();veriDegisti()};");
const i = s.lastIndexOf('<script>');
s = s.slice(0, i) + ['capacitor', 'bildirim', 'telefon', 'tarayici', 'supabase', 'ayar', 'bulut'].map((x) => `<script src="${x}.js"></script>`).join('\n') + '\n' + s.slice(i);

rmSync('www', { recursive: true, force: true });
mkdirSync('www/yazi', { recursive: true });
writeFileSync('www/index.html', s);
const nm = 'node_modules/';
for (const [a, b] of [
  [nm + '@capacitor/core/dist/capacitor.js', 'capacitor.js'],
  [nm + '@capacitor/local-notifications/dist/plugin.js', 'bildirim.js'],
  [nm + '@capacitor/app/dist/plugin.js', 'telefon.js'],
  [nm + '@capacitor/browser/dist/plugin.js', 'tarayici.js'],
  [nm + '@supabase/supabase-js/dist/umd/supabase.js', 'supabase.js'],
  ['src/ayar.js', 'ayar.js'], ['src/bulut.js', 'bulut.js'],
  ['src/manifest.webmanifest', 'manifest.webmanifest'], ['src/ikon-192.png', 'ikon-192.png'], ['src/ikon-512.png', 'ikon-512.png'],
  [nm + 'pdfjs-dist/LICENSE', 'pdfjs/LICENSE'],
  ...['pdf.min.mjs', 'pdf.worker.min.mjs'].map((x) => [nm + 'pdfjs-dist/legacy/build/' + x, 'pdfjs/' + x]),
  ...['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm'].map((x) => [nm + 'pdfjs-dist/wasm/' + x, 'pdfjs/wasm/' + x]),
  ...['latin', 'latin-ext'].flatMap((k) => [500, 600, 700, 800].map((w) => [`${nm}@fontsource/gabarito/files/gabarito-${k}-${w}-normal.woff2`, `yazi/gabarito-${k}-${w}-normal.woff2`])),
]) cpSync(a, 'www/' + b);
cpSync(nm + 'pdfjs-dist/standard_fonts', 'www/pdfjs/yazi', { recursive: true });
console.log('www hazır');
