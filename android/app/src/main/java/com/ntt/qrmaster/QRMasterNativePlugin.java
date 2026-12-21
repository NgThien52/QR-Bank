package com.ntt.qrmaster;

import android.app.Activity;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "QRMasterNative")
public class QRMasterNativePlugin extends Plugin {
    private static JSObject pendingSharePayload = null;
    private static QRMasterNativePlugin activeInstance = null;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    public static void dispatchSharePayload(JSObject payload) {
        pendingSharePayload = payload;
        if (activeInstance != null) {
            activeInstance.notifyListeners("shareReceived", payload, true);
        }
    }

    @PluginMethod
    public void getPendingShare(PluginCall call) {
        JSObject result = new JSObject();
        result.put("payload", pendingSharePayload);
        pendingSharePayload = null;
        call.resolve(result);
    }

    @PluginMethod
    public void setBrightness(PluginCall call) {
        Float level = call.getFloat("level", -1.0f);
        Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            WindowManager.LayoutParams lp = activity.getWindow().getAttributes();
            lp.screenBrightness = level;
            activity.getWindow().setAttributes(lp);
            call.resolve();
        });
    }
}
