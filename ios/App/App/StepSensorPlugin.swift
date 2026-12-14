import Capacitor
import CoreMotion
import CoreLocation
import AVFoundation
import AudioToolbox

/**
 * iOS counterpart of StepSensorPlugin.java (same JS name and methods: status / request / read).
 * Reads the motion coprocessor via CMPedometer. "total" is steps since local midnight, so it only
 * goes down at the start of a new day — the JS treats a drop like a reboot and starts counting again.
 */
@objc(StepSensorPlugin)
public class StepSensorPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StepSensorPlugin"
    public let jsName = "StepSensor"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)
    ]
    private let pedometer = CMPedometer()

    private func granted() -> Bool { CMPedometer.authorizationStatus() == .authorized }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["available": CMPedometer.isStepCountingAvailable(), "granted": granted()])
    }

    @objc func request(_ call: CAPPluginCall) {
        guard CMPedometer.isStepCountingAvailable(), CMPedometer.authorizationStatus() == .notDetermined else { status(call); return }
        // The first query shows the Motion & Fitness permission prompt; resolve once the user answers.
        pedometer.queryPedometerData(from: Date().addingTimeInterval(-60), to: Date()) { [weak self] _, _ in
            DispatchQueue.main.async { self?.status(call) }
        }
    }

    @objc func read(_ call: CAPPluginCall) {
        guard CMPedometer.isStepCountingAvailable() else { call.reject("No step sensor"); return }
        let auth = CMPedometer.authorizationStatus()
        if auth == .denied || auth == .restricted { call.reject("Permission denied"); return }
        let now = Date()
        pedometer.queryPedometerData(from: Calendar.current.startOfDay(for: now), to: now) { data, error in
            if let error = error { call.reject(error.localizedDescription); return }
            call.resolve(["total": data?.numberOfSteps.intValue ?? 0, "ts": Int(now.timeIntervalSince1970 * 1000)])
        }
    }
}

@objc(CardioTrackPlugin)
public class CardioTrackPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate, AVSpeechSynthesizerDelegate {
    public let identifier = "CardioTrackPlugin"
    public let jsName = "CardioTrack"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "drain", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "say", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "note", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private struct Phase: Equatable { let mode: String; let end: Double }
    private struct Fix { let seq: Int; let ts: Double; let lat: Double; let lon: Double; let accuracy: Double }

    private var manager: CLLocationManager?
    private let voice = AVSpeechSynthesizer()
    private var waiting: CAPPluginCall?
    private var timer: Timer?
    private var fixes: [Fix] = []
    private var lastSeq = 0
    private var running = false
    private var startedAt: Double = 0
    private var phases: [Phase] = []
    private var phaseIndex = 0
    private var elapsed: Double = 0
    private var syncedAt = Date()
    private var paused = false

    override public func load() {
        voice.delegate = self
        DispatchQueue.main.async {
            let manager = CLLocationManager()
            manager.delegate = self
            manager.desiredAccuracy = kCLLocationAccuracyBest
            manager.distanceFilter = kCLDistanceFilterNone
            manager.activityType = .fitness
            manager.pausesLocationUpdatesAutomatically = false
            self.manager = manager
        }
    }

    private func now() -> Double { paused ? elapsed : elapsed + Date().timeIntervalSince(syncedAt) }

    private func apply(_ call: CAPPluginCall) {
        elapsed = call.getDouble("el") ?? 0
        paused = call.getBool("paused") ?? false
        syncedAt = Date()
        let plan: [Phase] = (call.getArray("phases") ?? []).compactMap { item in
            guard let row = item as? JSObject, let mode = row["m"] as? String, let end = (row["end"] as? NSNumber)?.doubleValue else { return nil }
            return Phase(mode: mode, end: end)
        }
        if plan != phases {
            phases = plan
            phaseIndex = plan.firstIndex { $0.end > elapsed } ?? plan.count
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let manager = self.manager else { call.reject("Location is not ready", "START_FAILED"); return }
            switch manager.authorizationStatus {
            case .notDetermined:
                self.waiting?.reject("Replaced by a newer request", "START_FAILED")
                self.waiting = call
                manager.requestWhenInUseAuthorization()
            case .authorizedAlways, .authorizedWhenInUse:
                self.launch(call, manager)
            default:
                call.reject("Location is blocked", "DENIED")
            }
        }
    }

    private func launch(_ call: CAPPluginCall, _ manager: CLLocationManager) {
        let ts = call.getDouble("ts") ?? 0
        let fresh = !running || startedAt != ts
        if fresh { fixes = []; lastSeq = 0; startedAt = ts; phases = [] }
        apply(call)
        running = true
        manager.allowsBackgroundLocationUpdates = true
        manager.showsBackgroundLocationIndicator = true
        manager.startUpdatingLocation()
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in self?.checkPhase() }
        call.resolve(["fresh": fresh])
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard manager.authorizationStatus != .notDetermined, let call = waiting else { return }
        waiting = nil
        start(call)
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard running else { return }
        for location in locations where location.horizontalAccuracy >= 0 {
            let ts = (location.timestamp.timeIntervalSince1970 * 1000).rounded()
            if ts < startedAt || ts <= (fixes.last?.ts ?? 0) { continue }
            lastSeq += 1
            fixes.append(Fix(seq: lastSeq, ts: ts, lat: location.coordinate.latitude, lon: location.coordinate.longitude, accuracy: location.horizontalAccuracy))
        }
        if fixes.count > 50000 { fixes.removeFirst(fixes.count - 50000) }
        checkPhase()
        notifyListeners("fix", data: ["seq": lastSeq])
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}

    private func checkPhase() {
        guard running, !paused, phaseIndex < phases.count else { return }
        let time = now()
        guard time >= phases[phaseIndex].end else { return }
        while phaseIndex < phases.count, time >= phases[phaseIndex].end { phaseIndex += 1 }
        AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
        speak(phaseIndex < phases.count ? (phases[phaseIndex].mode == "run" ? "Run" : "Walk") : "Intervals complete. Great work.")
    }

    private func speak(_ text: String) {
        guard !text.isEmpty else { return }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .voicePrompt, options: [.mixWithOthers, .duckOthers])
        try? session.setActive(true)
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = AVSpeechSynthesisVoice(language: "en-US")
        voice.speak(utterance)
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            if !self.voice.isSpeaking { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
        }
    }

    @objc func sync(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.apply(call); call.resolve() }
    }

    @objc func drain(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let after = call.getInt("after") ?? 0
            self.fixes.removeAll { $0.seq <= after }
            let rows: [[Double]] = self.fixes.map { [Double($0.seq), $0.ts, $0.lat, $0.lon, $0.accuracy] }
            call.resolve(["fixes": rows])
        }
    }

    @objc func say(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.speak(call.getString("text") ?? ""); call.resolve() }
    }

    @objc func note(_ call: CAPPluginCall) { call.resolve() }

    @objc func status(_ call: CAPPluginCall) {
        let on = CLLocationManager.locationServicesEnabled()
        DispatchQueue.main.async {
            let allowed = self.manager?.authorizationStatus
            call.resolve(["running": self.running, "ts": self.startedAt, "on": on, "granted": allowed == .authorizedAlways || allowed == .authorizedWhenInUse])
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.running = false
            self.timer?.invalidate()
            self.timer = nil
            self.manager?.stopUpdatingLocation()
            self.manager?.allowsBackgroundLocationUpdates = false
            call.resolve()
        }
    }
}

/// Bridge view controller that registers the app's own plugins (the iOS side of MainActivity.registerPlugin).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(StepSensorPlugin())
        bridge?.registerPluginInstance(CardioTrackPlugin())
    }
}
