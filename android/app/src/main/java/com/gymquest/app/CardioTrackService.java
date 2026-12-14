package com.gymquest.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class CardioTrackService extends Service implements LocationListener {
    interface Listener { void onFix(long seq); }

    private static final int NOTE_ID = 7301;
    private static final String CHANNEL = "cardio-activity";
    private static final int MAX_FIXES = 90000;

    static volatile CardioTrackService instance;
    static volatile Listener listener;
    static volatile boolean running;
    static volatile long startedAt;

    private static final ArrayList<double[]> fixes = new ArrayList<>();
    private static long seq;
    private static String[] modes = {};
    private static double[] ends = {};
    private static int current;
    private static double elapsed;
    private static long elapsedAt;
    private static boolean paused;
    private static String mode = "run";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable cue = this::onPhaseEnd;
    private LocationManager locations;
    private PowerManager.WakeLock wakeLock;
    private TextToSpeech voice;
    private boolean voiceReady;
    private String waiting;
    private AudioManager audio;
    private AudioFocusRequest focus;
    private String text = "Finding your location";
    private boolean listening;
    private boolean precise;

    static void reset(long ts) {
        synchronized (fixes) { fixes.clear(); seq = 0; }
        startedAt = ts;
        synchronized (fixes) { current = 0; modes = new String[0]; ends = new double[0]; }
        running = true;
    }

    static void setState(JSONObject data) {
        synchronized (fixes) {
            elapsed = data.optDouble("el", 0);
            elapsedAt = SystemClock.elapsedRealtime();
            paused = data.optBoolean("paused");
            mode = data.optString("mode", "run");
            JSONArray phases = data.optJSONArray("phases");
            int count = phases == null ? 0 : phases.length();
            String[] oldModes = modes;
            double[] oldEnds = ends;
            modes = new String[count];
            ends = new double[count];
            for (int i = 0; i < count; i++) {
                JSONObject phase = phases.optJSONObject(i);
                modes[i] = phase == null ? "run" : phase.optString("m", "run");
                ends[i] = phase == null ? 0 : phase.optDouble("end", 0);
            }
            if (!java.util.Arrays.equals(oldModes, modes) || !java.util.Arrays.equals(oldEnds, ends)) current = phaseAt(elapsed);
        }
        CardioTrackService service = instance;
        if (service != null) service.handler.post(() -> { service.planCue(); service.show(); });
    }

    static List<double[]> after(long last) {
        synchronized (fixes) {
            java.util.Iterator<double[]> each = fixes.iterator();
            while (each.hasNext() && each.next()[0] <= last) each.remove();
            return new ArrayList<>(fixes);
        }
    }

    private static double now() {
        return paused ? elapsed : elapsed + (SystemClock.elapsedRealtime() - elapsedAt) / 1000.0;
    }

    private static int phaseAt(double seconds) {
        for (int i = 0; i < ends.length; i++) if (seconds < ends[i]) return i;
        return ends.length;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        locations = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Activity recording", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setSound(null, null);
            channel.enableVibration(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            channel.setDescription("Shown while a run or walk is being recorded");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        voice = new TextToSpeech(this, status -> handler.post(() -> {
            voiceReady = status == TextToSpeech.SUCCESS && voice != null;
            if (!voiceReady) return;
            voice.setLanguage(Locale.US);
            voice.setAudioAttributes(spoken());
            voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {}
                @Override public void onDone(String id) { handler.post(CardioTrackService.this::giveBackAudio); }
                @Override public void onError(String id) { handler.post(CardioTrackService.this::giveBackAudio); }
            });
            if (waiting != null) { String words = waiting; waiting = null; speak(words); }
        }));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION : 0;
        try {
            ServiceCompat.startForeground(this, NOTE_ID, notification(), type);
        } catch (RuntimeException e) {
            running = false;
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!running) { stopSelf(); return START_NOT_STICKY; }
        if (wakeLock == null) {
            wakeLock = ((PowerManager) getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RepWise:cardio");
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(12 * 60 * 60 * 1000L);
        }
        listen();
        planCue();
        return START_NOT_STICKY;
    }

    @SuppressLint("MissingPermission")
    private void listen() {
        if (listening) locations.removeUpdates(this);
        listening = false;
        String[] wanted = { LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER };
        for (String provider : wanted) {
            try {
                if (!locations.getAllProviders().contains(provider)) continue;
                locations.requestLocationUpdates(provider, 1000, 0, this, Looper.getMainLooper());
                listening = true;
            } catch (SecurityException | IllegalArgumentException ignored) {
                continue;
            }
        }
    }

    @Override
    public void onLocationChanged(Location location) {
        if (!running) return;
        boolean gps = LocationManager.GPS_PROVIDER.equals(location.getProvider());
        if (gps) precise = true;
        else if (precise) return;
        long age = Math.max(0, (SystemClock.elapsedRealtimeNanos() - location.getElapsedRealtimeNanos()) / 1000000L);
        long time = System.currentTimeMillis() - age;
        if (time < startedAt) return;
        long id;
        synchronized (fixes) {
            id = ++seq;
            fixes.add(new double[] { id, time, location.getLatitude(), location.getLongitude(), location.hasAccuracy() ? location.getAccuracy() : 999 });
            if (fixes.size() > MAX_FIXES) fixes.remove(0);
        }
        Listener target = listener;
        if (target != null) target.onFix(id);
    }

    @Override public void onProviderEnabled(String provider) {}
    @Override public void onProviderDisabled(String provider) {}
    @Override public void onStatusChanged(String provider, int status, Bundle extras) {}

    private void planCue() {
        handler.removeCallbacks(cue);
        synchronized (fixes) {
            if (paused || current >= ends.length) return;
            handler.postDelayed(cue, Math.max(0, (long) ((ends[current] - now()) * 1000) + 20));
        }
    }

    private void onPhaseEnd() {
        String next;
        synchronized (fixes) {
            if (paused || current >= ends.length) return;
            int phase = phaseAt(now());
            if (phase <= current) { planCue(); return; }
            current = phase;
            next = phase >= ends.length ? null : modes[phase];
            if (next != null) mode = next;
        }
        if (next == null) { buzz(new long[] { 0, 300, 100, 300, 100, 300 }); speak("Intervals complete. Great work."); }
        else if (next.equals("run")) { buzz(new long[] { 0, 400, 120, 400 }); speak("Run"); }
        else { buzz(new long[] { 0, 250 }); speak("Walk"); }
        show();
        planCue();
    }

    private void buzz(long[] pattern) {
        Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator == null || !vibrator.hasVibrator()) return;
        AudioAttributes alarm = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
        if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1), alarm);
        else vibrator.vibrate(pattern, -1, alarm);
    }

    private AudioAttributes spoken() {
        return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    }

    void speak(String words) {
        handler.post(() -> {
            if (words == null || words.isEmpty() || voice == null) return;
            if (!voiceReady) { waiting = words; return; }
            if (Build.VERSION.SDK_INT >= 26) {
                if (focus == null) focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(spoken()).build();
                audio.requestAudioFocus(focus);
            }
            if (voice.speak(words, TextToSpeech.QUEUE_FLUSH, null, "cue") != TextToSpeech.SUCCESS) giveBackAudio();
        });
    }

    private void giveBackAudio() {
        if (Build.VERSION.SDK_INT >= 26 && focus != null && (voice == null || !voice.isSpeaking())) audio.abandonAudioFocusRequest(focus);
    }

    void setText(String words) {
        handler.post(() -> { text = words; show(); });
    }

    private void show() {
        if (running) getSystemService(NotificationManager.class).notify(NOTE_ID, notification());
    }

    private Notification notification() {
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent tap = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String title;
        double seconds;
        boolean still;
        synchronized (fixes) {
            still = paused;
            title = still ? "Paused" : mode.equals("walk") ? "Recording: walking" : "Recording: running";
            seconds = now();
        }
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_run)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(tap)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(!still)
            .setUsesChronometer(!still)
            .setWhen(System.currentTimeMillis() - (long) (seconds * 1000))
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        locations.removeUpdates(this);
        if (voice != null) { voice.stop(); voice.shutdown(); voice = null; }
        if (Build.VERSION.SDK_INT >= 26 && focus != null) audio.abandonAudioFocusRequest(focus);
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        running = false;
        instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
