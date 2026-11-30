package space.moskvol.melo;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "MeloNative", permissions = {
    @Permission(alias = "microphone", strings = {Manifest.permission.RECORD_AUDIO})
})
public class MeloNativePlugin extends Plugin {
    private static final String ALIAS = "melo.auth.v1";
    private SharedPreferences prefs() { return getContext().getSharedPreferences("melo.secure", 0); }
    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null);
        if (!store.containsAlias(ALIAS)) {
            KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build()); gen.generateKey();
        }
        return (SecretKey) store.getKey(ALIAS, null);
    }
    private String storageKey(PluginCall call) {
        String k = call.getString("key");
        if (k == null || !k.matches("sb-[A-Za-z0-9_.:-]{1,200}")) throw new IllegalArgumentException("Invalid auth key");
        return k;
    }
    @PluginMethod public void get(PluginCall call) {
        try {
            String k = storageKey(call), stored = prefs().getString(k, null); JSObject result = new JSObject();
            if (stored == null) result.put("value", org.json.JSONObject.NULL);
            else {
                String[] parts = stored.split(":", 2); Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
                cipher.updateAAD(k.getBytes(StandardCharsets.UTF_8));
                result.put("value", new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8));
            }
            call.resolve(result);
        } catch (Exception e) { call.reject("Secure session could not be read", e); }
    }
    @PluginMethod public void set(PluginCall call) {
        try {
            String k = storageKey(call), value = call.getString("value");
            if (value == null) throw new IllegalArgumentException("Missing value");
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key());
            cipher.updateAAD(k.getBytes(StandardCharsets.UTF_8));
            String encrypted = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":" +
                Base64.encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
            if (!prefs().edit().putString(k, encrypted).commit()) throw new Exception("Storage failed");
            call.resolve();
        } catch (Exception e) { call.reject("Secure session could not be saved", e); }
    }
    @PluginMethod public void remove(PluginCall call) {
        try { if (!prefs().edit().remove(storageKey(call)).commit()) throw new Exception("Storage failed"); call.resolve(); }
        catch (Exception e) { call.reject("Secure session could not be removed", e); }
    }
    @PluginMethod public void environment(PluginCall call) {
        JSObject result = new JSObject();
        if (Build.VERSION.SDK_INT >= 31) result.put("seed", String.format("#%06x", getContext().getColor(android.R.color.system_accent1_500) & 0xffffff));
        else result.put("seed", org.json.JSONObject.NULL);
        result.put("reducedMotion", Settings.Global.getFloat(getContext().getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f);
        result.put("firebase", getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName()) != 0); call.resolve(result);
    }
    @PluginMethod public void microphone(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) call.resolve();
        else requestPermissionForAlias("microphone", call, "micResult");
    }
    @PluginMethod public void notificationSettings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
        call.resolve();
    }
    @PermissionCallback private void micResult(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) call.resolve();
        else call.reject("Разрешите доступ к микрофону для записи голосового сообщения");
    }
    // No remote document may execute inside the bridge-enabled WebView.
    @Override public Boolean shouldOverrideLoad(Uri uri) {
        if ("https".equals(uri.getScheme()) && "localhost".equals(uri.getHost()) && uri.getPort() == -1) return null;
        if ("https".equals(uri.getScheme()) || "mailto".equals(uri.getScheme()) || "tel".equals(uri.getScheme())) {
            try { getActivity().startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)); }
            catch (Exception ignored) { }
        }
        return true;
    }
}
