package com.ntt.qrmaster;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(QRMasterNativePlugin.class);
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(true);
        handleIncomingShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingShareIntent(intent);
    }

    private void handleIncomingShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (!Intent.ACTION_SEND.equals(action) || type == null) return;

        if ("text/plain".equals(type)) {
            String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (sharedText != null && !sharedText.isEmpty()) {
                JSObject payload = new JSObject();
                payload.put("type", "text");
                payload.put("text", sharedText);
                QRMasterNativePlugin.dispatchSharePayload(payload);
            }
        } else if (type.startsWith("image/")) {
            Uri imageUri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (imageUri != null) {
                try (InputStream is = getContentResolver().openInputStream(imageUri)) {
                    if (is != null) {
                        ByteArrayOutputStream baos = new ByteArrayOutputStream();
                        byte[] buffer = new byte[8192];
                        int read;
                        while ((read = is.read(buffer)) != -1) {
                            baos.write(buffer, 0, read);
                        }
                        String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                        String mime = getContentResolver().getType(imageUri);
                        if (mime == null || mime.isEmpty()) {
                            mime = "image/png";
                        }
                        JSObject payload = new JSObject();
                        payload.put("type", "image");
                        payload.put("mimeType", mime);
                        payload.put("imageDataUrl", "data:" + mime + ";base64," + b64);
                        QRMasterNativePlugin.dispatchSharePayload(payload);
                    }
                } catch (Exception ignored) {
                }
            }
        }
    }
}
