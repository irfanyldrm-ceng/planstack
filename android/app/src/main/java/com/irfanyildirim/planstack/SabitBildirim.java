package com.irfanyildirim.planstack;

import android.app.AlarmManager;
import android.app.Notification;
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
 * Panelin en üstünde kalsın diye SabitServis'in renkli bildirimi olarak gösterilir; servis başlayamazsa düz bildirim olur.
 */
final class SabitBildirim {

    static final String SILINDI = "com.irfanyildirim.planstack.SABIT_SILINDI";
    static final String YENI_GUN = "com.irfanyildirim.planstack.YENI_GUN";
    /* Kanalın önemi sonradan yükseltilemediği için yeni kanal; eskisi ("sabit") sessiz bölümde en altta kalıyordu. */
    static final String KANAL = "sabit-ust";
    static final int NO = 7000;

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
        geceAlarmi(c);
        Notification b = kur(c);
        if (b == null) {
            // Başlatılmış ama henüz açılmamış servis kendi kapanır; onu buradan durdurmak uygulamayı çökertir.
            if (SabitServis.calisiyor) c.stopService(new Intent(c, SabitServis.class));
            yonetici.cancel(NO);
            return;
        }
        if (!SabitServis.calisiyor) {
            try {
                c.startForegroundService(new Intent(c, SabitServis.class));
                return;
            } catch (IllegalStateException | SecurityException e) {
                // Arka planda başlatmaya izin yok: düz bildirim göster, uygulama açılınca servis başlar.
            }
        }
        yonetici.notify(NO, b);
    }

    /** Bugünün bildirimi; kapalıysa ya da bugün iş kalmadıysa null. */
    static Notification kur(Context c) {
        SharedPreferences k = kayit(c);
        if (!k.getBoolean("acik", false)) return null;
        String bugun = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        JSONObject gun = null;
        try {
            gun = new JSONObject(k.getString("gunler", "{}")).optJSONObject(bugun);
        } catch (JSONException e) {
            // bozuk kayıt: gösterilecek bir şey yok
        }
        JSONArray isler = gun == null ? null : gun.optJSONArray("isler");
        if (isler == null || isler.length() == 0) return null;

        StringBuilder uzun = new StringBuilder();
        StringBuilder kisa = new StringBuilder();
        for (int i = 0; i < isler.length(); i++) {
            String is = isler.optString(i);
            uzun.append(i == 0 ? "" : "\n").append(i + 1).append(". ").append(is);
            kisa.append(i == 0 ? "" : ", ").append(is);
        }
        return taslak(c, gun.optString("baslik"), kisa).setStyle(new NotificationCompat.BigTextStyle().bigText(uzun)).build();
    }

    static NotificationCompat.Builder taslak(Context c, CharSequence baslik, CharSequence metin) {
        NotificationManager yonetici = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        yonetici.deleteNotificationChannel("sabit");
        NotificationChannel kanal = new NotificationChannel(KANAL, "Günlük liste (en üstte)", NotificationManager.IMPORTANCE_DEFAULT);
        kanal.setShowBadge(false);
        kanal.setSound(null, null);
        kanal.enableVibration(false);
        kanal.enableLights(false);
        yonetici.createNotificationChannel(kanal);

        Intent ac = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        int bayrak = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return new NotificationCompat.Builder(c, KANAL)
            .setSmallIcon(R.drawable.ic_stat_plan)
            .setColor(0xFF1A1033)
            .setColorized(true)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentTitle(baslik)
            .setContentText(metin)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setContentIntent(PendingIntent.getActivity(c, NO, ac, bayrak))
            .setDeleteIntent(PendingIntent.getBroadcast(c, NO, alici(c, SILINDI), bayrak));
    }

    /** Uygulama son kullanılanlardan kaydırılınca bazı telefonlar servisi kapatıyor: birazdan yeniden göster. */
    static void birazdan(Context c) {
        AlarmManager alarm = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent is = PendingIntent.getBroadcast(c, NO + 2, alici(c, SILINDI), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            alarm.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 2000, is);
        } catch (SecurityException e) {
            alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 2000, is);
        }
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
