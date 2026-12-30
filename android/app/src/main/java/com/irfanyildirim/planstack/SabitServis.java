package com.irfanyildirim.planstack;

import android.app.Notification;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.ServiceCompat;

/** Tek işi günlük liste bildirimini taşımak; arka planda hesap yapmaz, internete çıkmaz. */
public class SabitServis extends Service {

    static volatile boolean calisiyor;

    @Override
    public int onStartCommand(Intent intent, int bayrak, int no) {
        Notification b = SabitBildirim.kur(this);
        // startForegroundService sonrası bildirim göstermek zorunlu; liste bu arada boşaldıysa gösterip hemen kapat.
        Notification g = b != null ? b : SabitBildirim.taslak(this, "Bugünün işleri bitti", "").build();
        try {
            int tur = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
            ServiceCompat.startForeground(this, SabitBildirim.NO, g, tur);
        } catch (IllegalStateException | SecurityException e) {
            // Sistem servisi yeniden başlattı ama ön plana izin vermedi: en azından düz bildirim kalsın.
            if (b != null) getSystemService(android.app.NotificationManager.class).notify(SabitBildirim.NO, b);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (b == null) {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        calisiyor = true;
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent kok) {
        SabitBildirim.birazdan(this);
    }

    @Override
    public void onDestroy() {
        calisiyor = false;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
