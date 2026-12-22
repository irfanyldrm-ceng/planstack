# PlanStack

Ders ve proje planı. Aynı kod hem web sitesini hem Android uygulamasını üretir.
GitHub'a her gönderdiğinde site yenilenir ve yeni APK hazırlanır.

## 1. Uygulamayı çıkar (bilgisayarda, tarayıcıdan)

1. github.com > **+ > New repository**. Ad: `planstack`, **Public**, README ekleme. **Create repository**.
2. **Settings > Secrets and variables > Actions > New repository secret**. Name: `IMZA`, Secret: `IMZA.txt` içindeki satırın tamamı.
3. **Code** sekmesi > **uploading an existing file**. Bu klasörün içindekilerin hepsini sürükle, **Commit changes**. `IMZA.txt` dosyasını yükleme.
4. **Settings > Pages > Source**: **GitHub Actions**.
5. **Actions** sekmesinde "Android APK" yeşil olunca telefondan indir ve kur:
   `https://github.com/KULLANICI/planstack/releases/tag/apk`
6. "Web sitesi" kırmızıysa o çalışmayı aç, **Re-run jobs > Re-run all jobs** de.

Site adresin: `https://KULLANICI.github.io/planstack/`

Bu haliyle uygulama ve bildirimler çalışır, veriler yalnızca o cihazda durur.

## 2. Telefon ve siteyi eşitle (yaklaşık 10 dakika)

1. supabase.com'da ücretsiz bir proje aç.
2. **SQL Editor**'e `supabase.sql` dosyasının içini yapıştır, çalıştır.
3. **Authentication > Users > Add user > Create new user**: e-posta ve şifreni yaz, **Auto Confirm User** açık olsun.
   Arkadaşların da kullanacaksa onları da buradan ekle. Herkes yalnızca kendi planını görür.
4. **Authentication > Sign In / Providers** kısmında **Allow new users to sign up** seçeneğini kapat. Böylece senden başka kimse hesap açamaz.
5. **Settings > API Keys** kısmından *publishable* anahtarı, **Connect** penceresinden proje adresini (`https://....supabase.co`) al.
6. GitHub'da `src/ayar.js` dosyasını aç, kalem simgesine bas, ikisini yaz, **Commit changes**.

7. Yeni APK'yı eskisinin üstüne kur. İlk girişte telefondaki kayıtların buluta kendiliğinden taşınır.

`sb_secret_` ile başlayan anahtarı hiçbir dosyaya yazma. Yazarsan derleme zaten durur.

## Şimdiki verilerini taşı

Claude'daki sayfanın en altında **Yedeği kopyala**, yeni uygulamanın en altında **Yedekten yükle**.

## Bildirimler

- Sabah özeti (08:30) ve akşam kalan işler (21:00); saatler uygulamanın altından değişir
- Teslime 3 gün, 1 gün ve son gün; sınava 7, 3, 1 gün ve sınav günü
- Saat verdiğin çalışmalardan 10 dakika, saatli teslimlerden 2 saat önce

Uygulama her açıldığında sonraki 30 günün bildirimleri yeniden kurulur. Siteden yaptığın değişikliğin bildirime yansıması için telefonda uygulamayı bir kez açman gerekir.

## Dosyalar

| Dosya | Ne işe yarar |
|---|---|
| `src/index.html` | Uygulamanın tamamı: ekranlar, tasarım, mantık |
| `src/uygulama.js` | Bildirimler, geri tuşu, durum çubuğu |
| `src/bulut.js` | Supabase senkronu ve çevrimdışı kayıt |
| `src/ayar.js` | Supabase adresi ve anahtarı |
| `.github/workflows/yayinla.yml` | APK'yı ve siteyi üreten iş |

Bilgisayarda denemek için: Node 24 ile `npm ci` ve `npm run hazirla`, sonra `www/index.html`.
`IMZA.txt` dosyasını kaybetme ve kimseyle paylaşma. Kaybolursa yeni sürüm eskisinin üstüne kurulamaz.
