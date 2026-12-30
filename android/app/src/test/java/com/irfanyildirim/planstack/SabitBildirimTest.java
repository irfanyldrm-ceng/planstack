package com.irfanyildirim.planstack;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.Application;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.android.controller.ServiceController;
import org.robolectric.annotation.Config;
import org.robolectric.shadow.api.Shadow;
import org.robolectric.shadows.ShadowContextWrapper;
import org.robolectric.shadows.ShadowNotificationManager;
import org.robolectric.shadows.ShadowService;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = { 26, 34, 36 }, application = Application.class)
public class SabitBildirimTest {

    private final Application c = RuntimeEnvironment.getApplication();
    private final NotificationManager y = c.getSystemService(NotificationManager.class);

    // Shadows.shadowOf yeni SDK'da kaldırılmış sınıflara baktığı için derlenmiyor.
    private ShadowContextWrapper uyg() {
        return Shadow.extract(c);
    }

    private ShadowNotificationManager bil() {
        return Shadow.extract(y);
    }

    private ShadowService ser(SabitServis s) {
        return Shadow.extract(s);
    }

    private String liste(String... isler) {
        String gun = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        return "{\"" + gun + "\":{\"baslik\":\"Bugün " + isler.length + " iş kaldı\",\"isler\":[\"" + String.join("\",\"", isler) + "\"]}}";
    }

    private String uzun(Notification n) {
        return String.valueOf(n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
    }

    @After
    public void son() {
        SabitServis.calisiyor = false;
    }

    @Test
    public void enUstte() {
        y.createNotificationChannel(new NotificationChannel("sabit", "eski", NotificationManager.IMPORTANCE_LOW));
        SabitBildirim.kaydet(c, true, liste("Kitap", "10:30 Greedy", "Rapor"));
        Intent i = uyg().getNextStartedService();
        assertNotNull("servis başlamalı", i);
        ServiceController<SabitServis> s = Robolectric.buildService(SabitServis.class, i).create().startCommand(0, 1);
        assertTrue(SabitServis.calisiyor);
        Notification n = ser(s.get()).getLastForegroundNotification();
        assertEquals("1. Kitap\n2. 10:30 Greedy\n3. Rapor", uzun(n));
        assertTrue(n.extras.getBoolean(Notification.EXTRA_COLORIZED));
        assertTrue((n.flags & Notification.FLAG_ONGOING_EVENT) != 0);
        NotificationChannel k = y.getNotificationChannel(n.getChannelId());
        assertEquals(NotificationManager.IMPORTANCE_DEFAULT, k.getImportance());
        assertNull("sessiz olmalı", k.getSound());
        assertNull("eski kanal silinmeli", y.getNotificationChannel("sabit"));

        // Sıra değişince servis yeniden başlamadan aynı bildirim güncellenir.
        SabitBildirim.kaydet(c, true, liste("Rapor", "Kitap"));
        assertNull(uyg().getNextStartedService());
        assertEquals("1. Rapor\n2. Kitap", uzun(bil().getNotification(SabitBildirim.NO)));

        SabitBildirim.kaydet(c, true, "{}");
        assertNotNull("servis durmalı", uyg().getNextStoppedService());
        s.destroy();
        assertFalse(SabitServis.calisiyor);
        assertNull(bil().getNotification(SabitBildirim.NO));
    }

    /** İş işaretlenip liste servis açılmadan boşalırsa çökmemeli, bildirim de kalmamalı. */
    @Test
    public void baslarkenBosalirsa() {
        SabitBildirim.kaydet(c, true, liste("Tek iş"));
        Intent i = uyg().getNextStartedService();
        SabitBildirim.kaydet(c, true, "{}");
        assertNull("açılmamış servis durdurulmamalı", uyg().getNextStoppedService());
        SabitServis s = Robolectric.buildService(SabitServis.class, i).create().startCommand(0, 1).get();
        assertTrue("önce ön plana geçip sonra kapanmalı", ser(s).isForegroundStopped());
        assertTrue(ser(s).isStoppedBySelf());
        assertFalse(SabitServis.calisiyor);
    }

    @Test
    public void kapaliyken() {
        SabitBildirim.kaydet(c, false, liste("Tek iş"));
        assertNull(uyg().getNextStartedService());
    }
}
