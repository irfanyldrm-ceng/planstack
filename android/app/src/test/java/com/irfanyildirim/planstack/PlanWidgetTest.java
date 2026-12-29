package com.irfanyildirim.planstack;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Application;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.widget.FrameLayout;
import java.io.File;
import java.io.FileOutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

/** Widget'ı gerçek Android çizimiyle resme döker: build/widget/*.png */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 34, application = Application.class, qualifiers = "w411dp-h891dp-xxhdpi")
public class PlanWidgetTest {

    static final String VERI =
        "{'son':'2027-01-22','zemin':'#ffffff','yazi':'#1a1033','soluk':'#6b6280','gunler':{" +
        "'2026-12-24':{'biten':1,'isler':[{'saat':'19:00','ad':'Greedy algoritmalar','ders':'Algoritmalara Giriş','renk':'#ffc8b5'},{'saat':'21:00','ad':'Rapor yaz','ders':'KNIME','renk':'#ffe5a1'},{'saat':'','ad':'Kütüphane kitabını geri ver','ders':'','renk':'#dedaE8'},{'saat':'','ad':'Son gün: Vhdl projesi','ders':'Mikroişlemciler','renk':'#c1d5ff'},{'saat':'','ad':'Beşinci iş','ders':'','renk':'#b8e7cc'}]}," +
        "'2026-12-23':{'biten':0,'isler':[{'saat':'19:00','ad':'Greedy algoritmalar','ders':'Algoritmalara Giriş','renk':'#ffc8b5'},{'saat':'21:00','ad':'Rapor yaz','ders':'KNIME','renk':'#ffe5a1'}]}," +
        "'2026-12-25':{'biten':2,'isler':[]}}," +
        "'sinavlar':[{'gun':'2026-12-31','saat':'10:00','ad':'Algoritmalara Giriş finali','renk':'#ff9b78'}]}";

    private View ciz(String ad, String veri, String gun, int en, int boy) throws Exception {
        Application c = RuntimeEnvironment.getApplication();
        PlanWidget.kaydet(c, veri.replace('\'', '"'));
        Date d = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).parse(gun + " 12:00");
        FrameLayout kap = new FrameLayout(c);
        View v = PlanWidget.gorunum(c, en, boy, d).apply(c, kap);
        float y = c.getResources().getDisplayMetrics().density;
        int w = (int) (en * y), h = (int) (boy * y);
        v.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
        v.layout(0, 0, w, h);
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        File k = new File("build/widget");
        k.mkdirs();
        try (FileOutputStream o = new FileOutputStream(new File(k, ad + ".png"))) {
            b.compress(Bitmap.CompressFormat.PNG, 100, o);
        }
        return v;
    }

    private String yazi(View v, int id) {
        return String.valueOf(v.findViewById(id).getContentDescription());
    }

    private int isSayisi(View v) {
        return ((android.view.ViewGroup) v.findViewById(R.id.w_isler)).getChildCount();
    }

    /** Hiçbir kutu widget'ın dışına taşmamalı. */
    private void sigiyor(View v) {
        android.view.ViewGroup g = v.findViewById(R.id.w_isler);
        for (int i = 0; i < g.getChildCount(); i++) assertTrue("taşan satır " + i, g.getChildAt(i).getBottom() <= g.getHeight() + 6 * 3);
    }

    @Test
    public void bugun() throws Exception {
        View v = ciz("1-normal", VERI, "2026-12-24", 340, 170);
        assertEquals("Perşembe 24", yazi(v, R.id.w_baslik));
        assertEquals("5 iş kaldı", yazi(v, R.id.w_sayi));
        assertEquals("7 gün", yazi(v, R.id.w_sinav_gun));
        sigiyor(v);
        v = ciz("0-ornek", VERI, "2026-12-23", 340, 170);
        assertEquals(2, isSayisi(v));
        sigiyor(v);
        v = ciz("2-uzun", VERI, "2026-12-24", 340, 290);
        assertEquals(5, isSayisi(v));
        sigiyor(v);
        sigiyor(ciz("3-kucuk", VERI, "2026-12-24", 160, 110));
        sigiyor(ciz("3b-kare", VERI, "2026-12-24", 160, 190));
        sigiyor(ciz("3c-genis", VERI, "2026-12-24", 400, 110));
        sigiyor(ciz("4-koyu", VERI.replace("'yazi':'#1a1033','soluk':'#6b6280'", "'yazi':'#ffffff','soluk':'#b5accd'").replace("'zemin':'#ffffff'", "'zemin':'#151126'"), "2026-12-24", 340, 170));
    }

    @Test
    public void digerGunler() throws Exception {
        assertEquals("Bugünün işleri bitti.", yazi(ciz("5-bitti", VERI, "2026-12-25", 340, 170), R.id.w_bos));
        assertEquals("Yarın", yazi(ciz("6-yarin", VERI, "2026-12-30", 340, 170), R.id.w_sinav_gun));
        assertEquals("Bugün 10:00", yazi(ciz("7-sinav", VERI, "2026-12-31", 340, 170), R.id.w_sinav_gun));
        View v = ciz("7b-sinavsiz", VERI.replace("'gun':'2026-12-31'", "'gun':'2026-11-01'"), "2026-12-24", 340, 170);
        assertEquals(View.GONE, v.findViewById(R.id.w_sinav).getVisibility());
        assertEquals("PlanStack", yazi(ciz("8-eski", VERI, "2027-03-01", 340, 170), R.id.w_baslik));
        assertEquals("PlanStack", yazi(ciz("9-ilk", "{}", "2026-12-24", 340, 170), R.id.w_baslik));
    }

    /** Güncellemeden önce yazılmış veride işlerin rengi yok; widget yine de düzgün görünmeli. */
    @Test
    public void eskiVeri() throws Exception {
        sigiyor(ciz("11-eskiveri", VERI.replaceAll(",'(renk|soluk)':'[^']*'", ""), "2026-12-24", 340, 170));
    }

    @Test
    @Config(fontScale = 1.3f)
    public void buyukYazi() throws Exception {
        sigiyor(ciz("10-buyuk", VERI, "2026-12-24", 340, 170));
    }
}
