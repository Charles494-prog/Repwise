package com.gymquest.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.location.LocationManager;
import android.os.Build;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name = "CardioTrack", permissions = {
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class CardioTrackPlugin extends Plugin {
    @Override
    public void load() {
        CardioTrackService.listener = seq -> {
            JSObject data = new JSObject();
            data.put("seq", seq);
            notifyListeners("fix", data);
        };
    }

    private boolean mayLocate() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!mayLocate()) { requestPermissionForAlias("location", call, "locationAnswered"); return; }
        askNotifications(call);
    }

    @PermissionCallback
    private void locationAnswered(PluginCall call) {
        if (!mayLocate()) { call.reject("Location is blocked", "DENIED"); return; }
        askNotifications(call);
    }

    private void askNotifications(PluginCall call) {
        PermissionState state = getPermissionState("notifications");
        if (Build.VERSION.SDK_INT >= 33 && (state == PermissionState.PROMPT || state == PermissionState.PROMPT_WITH_RATIONALE)) {
            requestPermissionForAlias("notifications", call, "notificationsAnswered");
            return;
        }
        launch(call);
    }

    @PermissionCallback
    private void notificationsAnswered(PluginCall call) { launch(call); }

    private void launch(PluginCall call) {
        Context context = getContext();
        long ts = call.getData().optLong("ts");
        boolean fresh = !CardioTrackService.running || CardioTrackService.startedAt != ts;
        if (fresh) CardioTrackService.reset(ts);
        CardioTrackService.setState(call.getData());
        try {
            ContextCompat.startForegroundService(context, new Intent(context, CardioTrackService.class));
            JSObject result = new JSObject();
            result.put("fresh", fresh);
            call.resolve(result);
        } catch (RuntimeException e) {
            CardioTrackService.running = false;
            call.reject(String.valueOf(e.getMessage()), "START_FAILED");
        }
    }

    @PluginMethod
    public void sync(PluginCall call) {
        CardioTrackService.setState(call.getData());
        call.resolve();
    }

    @PluginMethod
    public void drain(PluginCall call) {
        JSArray fixes = new JSArray();
        for (double[] fix : CardioTrackService.after(call.getData().optLong("after"))) {
            JSArray row = new JSArray();
            row.put((long) fix[0]);
            row.put((long) fix[1]);
            try { row.put(fix[2]).put(fix[3]).put(fix[4]); } catch (org.json.JSONException e) { continue; }
            fixes.put(row);
        }
        JSObject result = new JSObject();
        result.put("fixes", fixes);
        call.resolve(result);
    }

    @PluginMethod
    public void say(PluginCall call) {
        CardioTrackService service = CardioTrackService.instance;
        if (service != null) service.speak(call.getString("text", ""));
        call.resolve();
    }

    @PluginMethod
    public void note(PluginCall call) {
        CardioTrackService service = CardioTrackService.instance;
        if (service != null) service.setText(call.getString("text", ""));
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("running", CardioTrackService.running);
        result.put("ts", CardioTrackService.startedAt);
        result.put("granted", mayLocate());
        LocationManager locations = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        result.put("on", locations == null || LocationManagerCompat.isLocationEnabled(locations));
        call.resolve(result);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        CardioTrackService.running = false;
        getContext().stopService(new Intent(getContext(), CardioTrackService.class));
        call.resolve();
    }
}
