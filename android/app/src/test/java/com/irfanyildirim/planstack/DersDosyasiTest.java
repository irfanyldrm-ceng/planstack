package com.irfanyildirim.planstack;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Application;
import android.content.Intent;
import java.nio.file.Files;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, application = Application.class)
public class DersDosyasiTest {

    @Test
    public void parcalarBirlesirVeAcilir() throws Exception {
        Application c = RuntimeEnvironment.getApplication();
        DersDosyasi.yaz(c, "eski.txt", new byte[] {9}, true);
        DersDosyasi.yaz(c, "Dönem sunumu.pptx", new byte[] {1, 2}, true);
        DersDosyasi.yaz(c, "Dönem sunumu.pptx", new byte[] {3}, false);
        assertArrayEquals(new byte[] {1, 2, 3}, Files.readAllBytes(DersDosyasi.yer(c, "Dönem sunumu.pptx").toPath()));
        assertTrue(!DersDosyasi.yer(c, "eski.txt").exists());
        assertTrue(DersDosyasi.yer(c, "../../kötü.txt").getCanonicalPath().startsWith(c.getCacheDir().getCanonicalPath()));
        Intent i = DersDosyasi.niyet(c, "Dönem sunumu.pptx", "application/x");
        assertEquals("content", i.getData().getScheme());
        assertEquals(c.getPackageName() + ".fileprovider", i.getData().getAuthority());
        assertTrue((i.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0);
    }
}
