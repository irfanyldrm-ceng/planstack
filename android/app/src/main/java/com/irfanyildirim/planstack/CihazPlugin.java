package com.irfanyildirim.planstack;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bildirimleri engelleyebilen telefon ayarlarını okur ve ilgili ayar sayfasını açar. */
@CapacitorPlugin(name = "Cihaz")
public class CihazPlugin extends Plugin {

    @PluginMethod
    public void bilgi(PluginCall call) {
        PowerManager pil = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject r = new JSObject();
        r.put("marka", Build.MANUFACTURER.toLowerCase(java.util.Locale.ROOT));
        r.put("pilSerbest", pil.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        r.put("widget", PlanWidget.var(getContext()));
        call.resolve(r);
    }

    /** Widget'ın verisi: renkler, gün gün işler ve sınavlar. */
    @PluginMethod
    public void widget(PluginCall call) {
        PlanWidget.kaydet(getContext().getApplicationContext(), call.getData().toString());
        call.resolve();
    }

    /** Telefonun "ana ekrana ekle" penceresini açar; ana ekran desteklemiyorsa oldu=false döner. */
    @PluginMethod
    public void widgetEkle(PluginCall call) {
        AppWidgetManager y = AppWidgetManager.getInstance(getContext());
        JSObject r = new JSObject();
        boolean oldu = false;
        try {
            oldu = y.isRequestPinAppWidgetSupported() && y.requestPinAppWidget(new ComponentName(getContext(), PlanWidget.class), null, null);
        } catch (RuntimeException e) {
            // ana ekran uygulaması izin vermedi: elle eklenir
        }
        r.put("oldu", oldu);
        call.resolve(r);
    }

    /** Bugün kalan işlerin sabit bildirimi: acik ve gün gün işler ({"2026-12-23": {"baslik": "...", "isler": ["..."]}}). */
    @PluginMethod
    public void sabit(PluginCall call) {
        JSObject gunler = call.getObject("gunler", new JSObject());
        SabitBildirim.kaydet(getContext().getApplicationContext(), Boolean.TRUE.equals(call.getBoolean("acik", false)), gunler.toString());
        call.resolve();
    }

    @PluginMethod
    public void ac(PluginCall call) {
        String ne = call.getString("ne", "");
        String paket = getContext().getPackageName();
        Intent sayfa = null;
        if ("bildirim".equals(ne)) {
            sayfa = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, paket);
        } else if ("pil".equals(ne)) {
            sayfa = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + paket));
        } else if ("otomatik".equals(ne)) {
            sayfa = new Intent().setComponent(
                new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")
            );
        }
        if (sayfa == null || !baslat(sayfa)) {
            baslat(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + paket)));
        }
        call.resolve();
    }

    private boolean baslat(Intent sayfa) {
        try {
            getActivity().startActivity(sayfa);
            return true;
        } catch (RuntimeException e) {
            return false; // bu telefonda öyle bir sayfa yok
        }
    }
}
