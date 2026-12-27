package com.irfanyildirim.planstack;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;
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
 * Ana ekran widget'ı: bugün kalan işler ve en yakın sınava kaç gün kaldığı.
 * Uygulama önümüzdeki günleri buraya yazar, widget uygulama kapalıyken de doğru günü gösterir.
 */
public class PlanWidget extends AppWidgetProvider {

    /* Yerleşimdeki ölçüler (dp): kaç iş sığacağını hesaplamak için. */
    private static final int KENAR = 24, BASLIK = 28, SATIR = 25, SINAV = 40;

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
        int zemin = renk(v.optString("zemin"), Color.WHITE);
        int yazi = renk(v.optString("yazi"), 0xFF1A1033);
        int soluk = (yazi & 0x00FFFFFF) | 0xC8000000;
        String bugun = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(simdi);

        RemoteViews g = new RemoteViews(c.getPackageName(), R.layout.widget);
        g.setInt(R.id.w_zemin, "setColorFilter", zemin);
        g.setTextColor(R.id.w_baslik, yazi);
        g.setTextColor(R.id.w_bos, soluk);
        g.removeAllViews(R.id.w_isler);
        g.setOnClickPendingIntent(android.R.id.background, ac(c));

        String son = v.optString("son");
        if (son.isEmpty() || bugun.compareTo(son) > 0) {
            g.setTextViewText(R.id.w_baslik, "PlanStack");
            bos(g, "Planını görmek için dokunup uygulamayı aç.");
            g.setViewVisibility(R.id.w_sinav, View.GONE);
            return g;
        }

        JSONObject gunler = v.optJSONObject("gunler");
        JSONObject gun = gunler == null ? null : gunler.optJSONObject(bugun);
        JSONArray isler = gun == null ? null : gun.optJSONArray("isler");
        int n = isler == null ? 0 : isler.length();

        JSONObject sinav = null;
        JSONArray sinavlar = v.optJSONArray("sinavlar");
        for (int i = 0; sinavlar != null && sinav == null && i < sinavlar.length(); i++) {
            JSONObject s = sinavlar.optJSONObject(i);
            if (s != null && s.optString("gun").compareTo(bugun) >= 0) sinav = s;
        }

        float olcek = Math.max(1f, c.getResources().getConfiguration().fontScale);
        float yer = boy - KENAR - BASLIK * olcek;
        boolean sinavVar = sinav != null && yer >= (SATIR + SINAV) * olcek;
        if (sinavVar) yer -= SINAV * olcek;
        int sigan = Math.max(1, (int) (yer / (SATIR * olcek)));

        if (n == 0) {
            boolean bitti = gun != null && gun.optInt("biten") > 0;
            g.setTextViewText(R.id.w_baslik, bitti ? "Bugünün işleri bitti" : "Bugün işin yok");
            bos(g, bitti ? "Hepsini tamamladın." : "Dokunup yeni iş ekleyebilirsin.");
        } else {
            g.setTextViewText(R.id.w_baslik, (en < 220 * olcek ? "" : "Bugün ") + n + " iş kaldı");
            g.setViewVisibility(R.id.w_bos, View.GONE);
            g.setViewVisibility(R.id.w_isler, View.VISIBLE);
            int gosterilen = n <= sigan ? n : sigan < 4 ? sigan : sigan - 1; // az yer varsa hepsi işlere, toplam sayı başlıkta yazıyor
            for (int i = 0; i < gosterilen; i++) {
                JSONObject is = isler.optJSONObject(i);
                if (is != null) satir(c, g, metin(is, soluk), yazi);
            }
            if (n > gosterilen && sigan >= 4) satir(c, g, "ve " + (n - gosterilen) + " iş daha", soluk);
        }

        g.setViewVisibility(R.id.w_sinav, sinavVar ? View.VISIBLE : View.GONE);
        if (sinavVar) {
            int kalan = kacGun(bugun, sinav.optString("gun"));
            String saat = sinav.optString("saat");
            g.setInt(R.id.w_sinav_zemin, "setColorFilter", renk(v.optString("kutu"), 0xFFE3D6FF));
            g.setTextViewText(R.id.w_sinav_ad, sinav.optString("ad"));
            g.setTextViewText(R.id.w_sinav_gun, kalan == 0 ? (saat.isEmpty() ? "bugün" : "bugün " + saat) : kalan == 1 ? "yarın" : kalan + " gün");
            int kutuYazi = renk(v.optString("kutuYazi"), yazi);
            g.setTextColor(R.id.w_sinav_ad, kutuYazi);
            g.setTextColor(R.id.w_sinav_gun, kutuYazi);
        }
        return g;
    }

    private static CharSequence metin(JSONObject is, int soluk) {
        SpannableStringBuilder m = new SpannableStringBuilder();
        String saat = is.optString("saat");
        String ders = is.optString("ders");
        if (!saat.isEmpty()) {
            m.append(saat, new StyleSpan(Typeface.BOLD), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE).append("  ");
        }
        m.append(is.optString("ad"));
        if (!ders.isEmpty()) m.append("  " + ders, new ForegroundColorSpan(soluk), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return m;
    }

    private static void satir(Context c, RemoteViews g, CharSequence metin, int renk) {
        RemoteViews s = new RemoteViews(c.getPackageName(), R.layout.widget_satir);
        s.setTextViewText(R.id.w_is, metin);
        s.setTextColor(R.id.w_is, renk);
        g.addView(R.id.w_isler, s);
    }

    private static void bos(RemoteViews g, String metin) {
        g.setTextViewText(R.id.w_bos, metin);
        g.setViewVisibility(R.id.w_bos, View.VISIBLE);
        g.setViewVisibility(R.id.w_isler, View.GONE);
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
