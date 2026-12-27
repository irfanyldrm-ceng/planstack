package com.irfanyildirim.planstack;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/** Derse eklenen dosyayı (sunum, rapor, kod) geçici klasöre yazar ve açabilen uygulamaya yalnızca okuma izniyle verir. */
final class DersDosyasi {

    private DersDosyasi() {}

    static File yer(Context c, String ad) {
        File k = new File(c.getCacheDir(), "dosya");
        k.mkdirs();
        return new File(k, ad.replaceAll("[^\\p{L}\\p{N}._ -]", "_"));
    }

    /** İlk parçada önceki geçici dosyalar silinir. */
    static void yaz(Context c, String ad, byte[] veri, boolean ilk) throws IOException {
        File f = yer(c, ad);
        if (ilk) {
            File[] eski = f.getParentFile().listFiles();
            if (eski != null) for (File e : eski) e.delete();
        }
        try (FileOutputStream o = new FileOutputStream(f, !ilk)) {
            o.write(veri);
        }
    }

    static Intent niyet(Context c, String ad, String tur) {
        File f = yer(c, ad);
        Uri u = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", f);
        String uz = ad.substring(ad.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT);
        String t = MimeTypeMap.getSingleton().getMimeTypeFromExtension(uz);
        if (t == null) t = tur == null || tur.isEmpty() ? "application/octet-stream" : tur;
        return new Intent(Intent.ACTION_VIEW).setDataAndType(u, t).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
    }
}
