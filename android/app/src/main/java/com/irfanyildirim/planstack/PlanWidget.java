package com.irfanyildirim.planstack;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.text.style.AbsoluteSizeSpan;
import android.text.style.ForegroundColorSpan;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Ana ekran widget'ı: bugün kalan işler ders renginde kutularda, en yakın sınav yanda büyük gün sayısıyla.
 * Uygulama önümüzdeki günleri buraya yazar, widget uygulama kapalıyken de doğru günü gösterir.
 */
public class PlanWidget extends AppWidgetProvider {

    /* Yerleşimdeki ölçüler (dp): yazıların genişliğini ve kaç iş sığacağını hesaplamak için. */
    private static final int KENAR = 24, BASLIK_ALT = 7, SATIR_IC = 10, SATIR_ARA = 5, YAN = 24, SINAV_EN = 112, SINAV_ARA = 10;
    /* Renkli kutuların yazısı iki görünümde de koyudur. */
    private static final int KOYU = 0xFF1A1033, KOYU_SOLUK = 0xFF483A5A, RENKSIZ = 0xFFF4F1FB;

    private static SharedPreferences kayit(Context c) {
        return c.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    private static int[] idler(Context c) {
        int[] r = AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, PlanWidget.class));
        return r == null ? new int[0] : r;
    }

    static boolean var(Context c) {
        return idler(c).length > 0;
    }

    static void kaydet(Context c, String veri) {
        kayit(c).edit().putString("veri", veri).apply();
        ciz(c);
    }

    static void ciz(Context c) {
        AppWidgetManager y = AppWidgetManager.getInstance(c);
        for (int id : idler(c)) ciz(c, y, id);
    }

    private static void ciz(Context c, AppWidgetManager y, int id) {
        Bundle b = y.getAppWidgetOptions(id);
        boolean yatay = c.getResources().getConfiguration().orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
        int boy = b.getInt(yatay ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        int en = b.getInt(yatay ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        y.updateAppWidget(id, gorunum(c, en > 0 ? en : 300, boy > 0 ? boy : 150, new Date()));
    }

    static RemoteViews gorunum(Context c, int en, int boy, Date simdi) {
        JSONObject v;
        try {
            v = new JSONObject(kayit(c).getString("veri", "{}"));
        } catch (JSONException e) {
            v = new JSONObject();
        }
        int yazi = renk(v.optString("yazi"), KOYU);
        int soluk = renk(v.optString("soluk"), (yazi & 0x00FFFFFF) | 0xC8000000);
        String bugun = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(simdi);
        float olcek = Math.max(1f, c.getResources().getConfiguration().fontScale);

        RemoteViews g = new RemoteViews(c.getPackageName(), R.layout.widget);
        g.setInt(R.id.w_zemin, "setColorFilter", renk(v.optString("zemin"), Color.WHITE));
        g.removeAllViews(R.id.w_isler);
        g.removeAllViews(R.id.w_alt);
        g.setViewVisibility(R.id.w_sinav, View.GONE);
        g.setOnClickPendingIntent(android.R.id.background, ac(c));

        String son = v.optString("son");
        if (son.isEmpty() || bugun.compareTo(son) > 0) {
            koy(g, R.id.w_baslik, yaz(c, "PlanStack", 23, 800, yazi, en - KENAR - 8, 1), "PlanStack");
            g.setViewVisibility(R.id.w_sayi, View.GONE);
            bos(c, g, "Planını görmek için dokunup uygulamayı aç.", soluk, en - KENAR - 8);
            return g;
        }

        JSONObject sinav = null;
        JSONArray sinavlar = v.optJSONArray("sinavlar");
        for (int i = 0; sinavlar != null && sinav == null && i < sinavlar.length(); i++) {
            JSONObject s = sinavlar.optJSONObject(i);
            if (s != null && s.optString("gun").compareTo(bugun) >= 0) sinav = s;
        }
        boolean yanda = sinav != null && en >= 270 * olcek;
        if (yanda) sinavKutusu(c, g, sinav, bugun, boy);
        int sol = en - KENAR - (yanda ? SINAV_EN + SINAV_ARA : 0);

        JSONObject gunler = v.optJSONObject("gunler");
        JSONObject gun = gunler == null ? null : gunler.optJSONObject(bugun);
        JSONArray isler = gun == null ? null : gun.optJSONArray("isler");
        int n = isler == null ? 0 : isler.length();

        String sayi = n == 0 ? "" : n + " iş";
        Bitmap sayiR = yaz(c, sayi, 15, 700, soluk, 80, 1);
        Locale tr = new Locale("tr", "TR");
        String uzun = new SimpleDateFormat("EEEE d", tr).format(simdi);
        int baslikEn = sol - 8 - (n == 0 ? 0 : Math.round(dp(c, sayiR.getWidth())) + 6);
        boolean sigar = kalem(c, 23, 800, yazi).measureText(uzun) <= baslikEn * c.getResources().getDisplayMetrics().density;
        Bitmap baslik = yaz(c, sigar ? uzun : new SimpleDateFormat("EEE d", tr).format(simdi), 23, 800, yazi, baslikEn, 1);
        koy(g, R.id.w_baslik, baslik, uzun);
        g.setViewVisibility(R.id.w_sayi, n == 0 ? View.GONE : View.VISIBLE);
        if (n > 0) koy(g, R.id.w_sayi, sayiR, n + " iş kaldı");

        float yer = boy - KENAR - BASLIK_ALT - dp(c, baslik.getHeight());
        int ic = sol - YAN;
        float tek = dp(c, yaz(c, "Ağ", 15, 700, KOYU, 60, 1).getHeight()) + SATIR_IC + SATIR_ARA;

        // Dar widget'ta sınav yanda değil, yer varsa en altta tek satır durur.
        if (sinav != null && !yanda && yer >= 2 * tek) {
            Bitmap kalan = yaz(c, kalan(sinav, bugun), 15, 800, KOYU, ic, 1);
            RemoteViews s = satir(c, renk(sinav.optString("renk"), RENKSIZ), yaz(c, sinav.optString("ad"), 15, 700, KOYU, ic - dp(c, kalan.getWidth()) - 8, 1), sinav.optString("ad"));
            s.setViewVisibility(R.id.w_sag, View.VISIBLE);
            koy(s, R.id.w_sag, kalan, kalan(sinav, bugun));
            g.addView(R.id.w_alt, s);
            yer -= tek;
        }

        if (n == 0) {
            boolean bitti = gun != null && gun.optInt("biten") > 0;
            bos(c, g, bitti ? "Bugünün işleri bitti." : "Bugün işin yok. Dokunup yeni iş ekleyebilirsin.", soluk, sol - 8);
            return g;
        }
        g.setViewVisibility(R.id.w_bos, View.GONE);
        g.setViewVisibility(R.id.w_isler, View.VISIBLE);

        // Hepsi sığıyorsa altında saati ve dersi yazan iki satırlı kutular, sığmıyorsa tek satırlılar.
        float cift = 0;
        Bitmap[] ciftR = new Bitmap[Math.min(n, 12)];
        for (int i = 0; i < ciftR.length; i++) {
            ciftR[i] = metin(c, isler.optJSONObject(i), ic, true);
            cift += dp(c, ciftR[i].getHeight()) + SATIR_IC + SATIR_ARA;
        }
        boolean iki = n <= ciftR.length && cift - SATIR_ARA <= yer;
        int sigan = iki ? n : Math.min(n, Math.max(1, (int) ((yer + SATIR_ARA) / tek)));
        for (int i = 0; i < sigan; i++) {
            JSONObject is = isler.optJSONObject(i);
            if (is == null) continue;
            String saat = is.optString("saat"), ders = is.optString("ders");
            g.addView(R.id.w_isler, satir(c, renk(is.optString("renk"), RENKSIZ), iki ? ciftR[i] : metin(c, is, ic, false),
                (saat.isEmpty() ? "" : saat + " ") + is.optString("ad") + (ders.isEmpty() ? "" : ", " + ders)));
        }
        return g;
    }

    /** Sağdaki renkli kutu: sınavın adı ve büyük gün sayısı. */
    private static void sinavKutusu(Context c, RemoteViews g, JSONObject sinav, String bugun, int boy) {
        String ad = sinav.optString("ad"), kalan = kalan(sinav, bugun);
        int ic = SINAV_EN - 24, gun = kacGun(bugun, sinav.optString("gun"));
        g.setViewVisibility(R.id.w_sinav, View.VISIBLE);
        g.setInt(R.id.w_sinav_zemin, "setColorFilter", renk(sinav.optString("renk"), RENKSIZ));
        Bitmap alt;
        if (gun > 1) {
            SpannableStringBuilder m = new SpannableStringBuilder(String.valueOf(gun));
            m.append(" gün", new AbsoluteSizeSpan(Math.round(kalem(c, 15, 800, KOYU).getTextSize())), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            alt = yaz(c, m, 46, 800, KOYU, ic, 1);
        } else {
            alt = yaz(c, kalan, 22, 800, KOYU, ic, 2);
        }
        koy(g, R.id.w_sinav_gun, alt, kalan);
        // En uzun kelime bölünmesin diye gerekirse yazı küçülür.
        float boyut = 15;
        for (String k : ad.split(" ")) while (boyut > 11 && dp(c, kalem(c, boyut, 700, KOYU).measureText(k)) > ic) boyut -= .5f;
        float satirBoy = dp(c, yaz(c, "Ağ", boyut, 700, KOYU, 60, 1).getHeight());
        int sigan = Math.max(1, Math.min(4, (int) ((boy - KENAR - 20 - dp(c, alt.getHeight())) / satirBoy)));
        koy(g, R.id.w_sinav_ad, yaz(c, ad, boyut, 700, KOYU, ic, sigan), ad);
    }

    private static String kalan(JSONObject sinav, String bugun) {
        int gun = kacGun(bugun, sinav.optString("gun"));
        String saat = sinav.optString("saat");
        return gun == 0 ? (saat.isEmpty() ? "Bugün" : "Bugün " + saat) : gun == 1 ? "Yarın" : gun + " gün";
    }

    private static Bitmap metin(Context c, JSONObject is, int en, boolean iki) {
        if (is == null) return yaz(c, "", 15, 700, KOYU, en, 1);
        String saat = is.optString("saat"), ders = is.optString("ders"), ad = is.optString("ad");
        if (!iki) {
            SpannableStringBuilder m = new SpannableStringBuilder();
            if (!saat.isEmpty()) m.append(saat + "  ", new ForegroundColorSpan(KOYU_SOLUK), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            return yaz(c, m.append(ad), 15, 700, KOYU, en, 1);
        }
        Bitmap ust = yaz(c, ad, 15, 700, KOYU, en, 1);
        String alt = saat + (saat.isEmpty() || ders.isEmpty() ? "" : ", ") + ders;
        if (alt.isEmpty()) return ust;
        Bitmap b = yaz(c, alt, 13, 500, KOYU_SOLUK, en, 1);
        Bitmap r = Bitmap.createBitmap(Math.max(ust.getWidth(), b.getWidth()), ust.getHeight() + b.getHeight(), Bitmap.Config.ARGB_8888);
        r.setDensity(ust.getDensity());
        Canvas t = new Canvas(r);
        t.setDensity(Bitmap.DENSITY_NONE);
        t.drawBitmap(ust, 0, 0, null);
        t.drawBitmap(b, 0, ust.getHeight(), null);
        return r;
    }

    private static RemoteViews satir(Context c, int renk, Bitmap metin, String okunan) {
        RemoteViews s = new RemoteViews(c.getPackageName(), R.layout.widget_satir);
        s.setInt(R.id.w_kutu, "setColorFilter", renk);
        koy(s, R.id.w_is, metin, okunan);
        return s;
    }

    private static void bos(Context c, RemoteViews g, String metin, int renk, int en) {
        koy(g, R.id.w_bos, yaz(c, metin, 16, 500, renk, en, 3), metin);
        g.setViewVisibility(R.id.w_bos, View.VISIBLE);
        g.setViewVisibility(R.id.w_isler, View.GONE);
    }

    private static void koy(RemoteViews g, int id, Bitmap b, String okunan) {
        g.setImageViewBitmap(id, b);
        g.setContentDescription(id, okunan);
    }

    private static float dp(Context c, float piksel) {
        return piksel / c.getResources().getDisplayMetrics().density;
    }

    private static TextPaint kalem(Context c, float sp, int kalinlik, int renk) {
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        p.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, sp, c.getResources().getDisplayMetrics()));
        p.setColor(renk);
        if (kalinlik == 800) p.setLetterSpacing(-.02f);
        try {
            p.setTypeface(c.getResources().getFont(kalinlik == 800 ? R.font.gabarito_800 : kalinlik == 700 ? R.font.gabarito_700 : R.font.gabarito_500));
        } catch (RuntimeException e) {
            p.setTypeface(kalinlik > 500 ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        }
        return p;
    }

    /** Yazıyı uygulamanın yazı tipiyle resme çevirir; en (dp) aşılırsa sonu üç nokta olur. */
    private static Bitmap yaz(Context c, CharSequence metin, float sp, int kalinlik, int renk, float en, int satir) {
        TextPaint p = kalem(c, sp, kalinlik, renk);
        int genis = Math.max(1, Math.round(en * c.getResources().getDisplayMetrics().density));
        CharSequence m = satir == 1 ? TextUtils.ellipsize(metin, p, genis, TextUtils.TruncateAt.END) : metin;
        StaticLayout l = StaticLayout.Builder.obtain(m, 0, m.length(), p, satir == 1 ? genis * 2 : genis)
            .setIncludePad(false).setMaxLines(satir).setEllipsize(TextUtils.TruncateAt.END).setEllipsizedWidth(satir == 1 ? genis * 2 : genis).build();
        float w = 1;
        for (int i = 0; i < l.getLineCount(); i++) w = Math.max(w, l.getLineWidth(i));
        Bitmap b = Bitmap.createBitmap(Math.min(genis + 2, (int) Math.ceil(w) + 1), Math.max(1, l.getHeight()), Bitmap.Config.ARGB_8888);
        b.setDensity(c.getResources().getDisplayMetrics().densityDpi);
        Canvas t = new Canvas(b);
        t.setDensity(Bitmap.DENSITY_NONE);
        l.draw(t);
        return b;
    }

    private static int renk(String s, int yoksa) {
        try {
            return Color.parseColor(s);
        } catch (RuntimeException e) {
            return yoksa;
        }
    }

    private static int kacGun(String a, String b) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        try {
            return Math.round((f.parse(b).getTime() - f.parse(a).getTime()) / 864e5f);
        } catch (ParseException e) {
            return 0;
        }
    }

    private static PendingIntent ac(Context c) {
        Intent i = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        return PendingIntent.getActivity(c, 7100, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager y, int[] idler) {
        for (int id : idler) ciz(c, y, id);
        SabitBildirim.geceAlarmi(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager y, int id, Bundle secenek) {
        ciz(c, y, id);
    }

    @Override
    public void onDisabled(Context c) {
        SabitBildirim.geceAlarmi(c);
    }
}
