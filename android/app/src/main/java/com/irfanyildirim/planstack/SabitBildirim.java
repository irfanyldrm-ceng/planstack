package com.irfanyildirim.planstack;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import androidx.core.app.NotificationCompat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Bugün kalan işleri bildirim panelinde sabit tutar. Uygulama önümüzdeki günlerin listesini buraya yazar;
 * uygulama kapalıyken gece yarısı yeni günün listesine geçilir, silinirse yeniden gösterilir.
 */
final class SabitBildirim {

    static final String SILINDI = "com.irfanyildirim.planstack.SABIT_SILINDI";
    static final String YENI_GUN = "com.irfanyildirim.planstack.YENI_GUN";
    private static final String KANAL = "sabit";
    private static final int NO = 7000;

    private SabitBildirim() {}

    private static SharedPreferences kayit(Context c) {
        return c.getSharedPreferences("sabit-bildirim", Context.MODE_PRIVATE);
    }

    static void kaydet(Context c, boolean acik, String gunler) {
        kayit(c).edit().putBoolean("acik", acik).putString("gunler", gunler).apply();
        goster(c);
    }

    static void goster(Context c) {
        NotificationManager yonetici = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        SharedPreferences k = kayit(c);
        geceAlarmi(c);
        if (!k.getBoolean("acik", false)) {
            yonetici.cancel(NO);
            return;
        }

        String bugun = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        JSONObject gun = null;
        try {
            gun = new JSONObject(k.getString("gunler", "{}")).optJSONObject(bugun);
        } catch (JSONException e) {
            // bozuk kayıt: gösterilecek bir şey yok
        }
        JSONArray isler = gun == null ? null : gun.optJSONArray("isler");
        if (isler == null || isler.length() == 0) {
            yonetici.cancel(NO);
            return;
        }

        NotificationChannel kanal = new NotificationChannel(KANAL, "Sabit günlük liste", NotificationManager.IMPORTANCE_LOW);
        kanal.setShowBadge(false);
        yonetici.createNotificationChannel(kanal);

        StringBuilder uzun = new StringBuilder();
        StringBuilder kisa = new StringBuilder();
        for (int i = 0; i < isler.length(); i++) {
            String is = isler.optString(i);
            uzun.append(i == 0 ? "" : "\n").append("• ").append(is);
            kisa.append(i == 0 ? "" : ", ").append(is);
        }

        Intent ac = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        int bayrak = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        yonetici.notify(
            NO,
            new NotificationCompat.Builder(c, KANAL)
                .setSmallIcon(R.drawable.ic_stat_plan)
                .setColor(0xFF1F4FD8)
                .setContentTitle(gun.optString("baslik"))
                .setContentText(kisa)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(uzun))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setContentIntent(PendingIntent.getActivity(c, NO, ac, bayrak))
                .setDeleteIntent(PendingIntent.getBroadcast(c, NO, alici(c, SILINDI), bayrak))
                .build()
        );
    }

    private static Intent alici(Context c, String eylem) {
        return new Intent(c, SabitAlici.class).setAction(eylem);
    }

    /** Sabit bildirim ya da widget kullanılıyorsa gece yarısı yeni güne geçişi kurar, ikisi de yoksa kaldırır. */
    static void geceAlarmi(Context c) {
        AlarmManager alarm = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent is = PendingIntent.getBroadcast(
            c,
            NO + 1,
            alici(c, YENI_GUN),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        if (!kayit(c).getBoolean("acik", false) && !PlanWidget.var(c)) {
            alarm.cancel(is);
            return;
        }
        Calendar gece = Calendar.getInstance();
        gece.add(Calendar.DAY_OF_YEAR, 1);
        gece.set(Calendar.HOUR_OF_DAY, 0);
        gece.set(Calendar.MINUTE, 0);
        gece.set(Calendar.SECOND, 5);
        try {
            alarm.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, gece.getTimeInMillis(), is);
        } catch (SecurityException e) {
            alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, gece.getTimeInMillis(), is);
        }
    }
}
