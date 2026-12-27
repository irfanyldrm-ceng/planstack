package com.irfanyildirim.planstack;

import static org.junit.Assert.assertEquals;

import android.app.Application;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;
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
        "{'son':'2027-01-22','zemin':'#ffffff','yazi':'#1a1033','kutu':'#ffc8b5','kutuYazi':'#1a1033','gunler':{" +
        "'2026-12-24':{'biten':1,'isler':[{'saat':'19:00','ad':'Greedy algoritmalar','ders':'Algoritmalara Giriş'},{'saat':'21:00','ad':'Rapor yaz','ders':'KNIME'},{'saat':'','ad':'Kütüphane kitabını geri ver','ders':''},{'saat':'','ad':'Dördüncü iş','ders':''},{'saat':'','ad':'Beşinci iş','ders':''}]}," +
        "'2026-12-25':{'biten':2,'isler':[]}}," +
        "'sinavlar':[{'gun':'2026-12-31','saat':'10:00','ad':'Algoritmalara Giriş: Final sınavı'}]}";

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
        return ((TextView) v.findViewById(id)).getText().toString();
    }

    @Test
    public void bugun() throws Exception {
        View v = ciz("1-normal", VERI, "2026-12-24", 340, 170);
        assertEquals("Bugün 5 iş kaldı", yazi(v, R.id.w_baslik));
        assertEquals("7 gün", yazi(v, R.id.w_sinav_gun));
        ciz("2-uzun", VERI, "2026-12-24", 340, 195);
        ciz("0-ornek", VERI.replace("{'saat':'','ad':'Dördüncü iş','ders':''},{'saat':'','ad':'Beşinci iş','ders':''}", "").replace("'ders':''},]", "'ders':''}]"), "2026-12-24", 340, 170);
        assertEquals("5 iş kaldı", yazi(ciz("3-kucuk", VERI, "2026-12-24", 160, 110), R.id.w_baslik));
        ciz("4-koyu", VERI.replace("'yazi':'#1a1033'", "'yazi':'#fffffe'").replace("#ffffff", "#151126"), "2026-12-24", 340, 170);
    }

    @Test
    public void digerGunler() throws Exception {
        assertEquals("Bugünün işleri bitti", yazi(ciz("5-bitti", VERI, "2026-12-25", 340, 170), R.id.w_baslik));
        View v = ciz("6-yarin", VERI, "2026-12-30", 340, 170);
        assertEquals("Bugün işin yok", yazi(v, R.id.w_baslik));
        assertEquals("yarın", yazi(v, R.id.w_sinav_gun));
        assertEquals("bugün 10:00", yazi(ciz("7-sinav", VERI, "2026-12-31", 340, 170), R.id.w_sinav_gun));
        assertEquals("PlanStack", yazi(ciz("8-eski", VERI, "2027-03-01", 340, 170), R.id.w_baslik));
        assertEquals("PlanStack", yazi(ciz("9-ilk", "{}", "2026-12-24", 340, 170), R.id.w_baslik));
    }

    @Test
    @Config(fontScale = 1.3f)
    public void buyukYazi() throws Exception {
        ciz("10-buyuk", VERI, "2026-12-24", 340, 170);
    }
}
