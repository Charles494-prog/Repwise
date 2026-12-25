# RepWise features

Built from graphify-out/GRAPH_REPORT.md and the code in www/. `[x]` only with an evidence link.

## Onboarding
- [ ] Step-by-step setup (name, sex, age, goal, days) with progress bar — www/ui.js, www/training.js, www/clarity.js
- [x] Setup never crashes or skips a question: a quick second tap, by touch or mouse, on an answer or on Continue never skips a question, starts the plan or closes the "Keep this target" warning; the step count is right from the first screen — www/index.html, www/ultraob.js — evidence: [.verify/2026-12-23-double-tap/](.verify/2026-12-23-double-tap/)
- [x] Blocked days say "Busy" at once and "Free" again when unblocked — www/training.js — evidence: [.verify/2026-12-23-double-tap/](.verify/2026-12-23-double-tap/)
- [ ] Height and weight wheels with kg/lbs and cm/ft-in switch — www/wheel.js
- [ ] Warning when a chosen target is unsafe ("Keep this target" / "Change it") — www/qa.js
- [ ] "Design by rank?" step, off by default, with live preview — www/rankthemeob.js
- [ ] Plan reveal ("Your plan starts" date card) — www/track.js
- [ ] "Get ready" screen before the plan's first day — www/track.js

## Today / Plan
- [ ] Today's plan, week plan and split — www/tabs.js, www/weekplan.js, www/modes.js, www/smart.js
- [ ] Focus suggestions and smart tips — www/focus.js, www/suggest.js
- [ ] Steps: automatic counter, pause, enter steps manually — www/track.js, www/health.js
- [ ] Sleep log ("Log last night" / edit) and 7-day average — www/track.js
- [ ] Challenges / quests, abandon a challenge — www/ui.js
- [ ] Learn / articles — www/smart.js, www/track.js

## Food
- [ ] Log food, search ingredients, favorites — www/addfood.js, www/foods.js
- [ ] My ingredients, My dishes, My meals (create, edit, delete) — www/addfood.js, www/mealsui.js
- [ ] Swipe-to-delete meal rows — www/mealsui.js
- [x] Snap a meal shows your photo at once, points out each food on it while the AI works, lets you correct a food or the dish name and looks up the numbers again; clear messages for no or dropped connection, slow or busy AI, and dark, blurry or non-food photos — www/snapmeal.js, www/aifood.js, test/e2e/aifood.test.js; evidence: [.verify/2026-12-25-snap-photo/](.verify/2026-12-25-snap-photo/)
- [x] Photo and barcode logging with your own AI key: free Google Gemini key or a paid Anthropic key, with the steps to get one — www/aifood.js. Graded 2026-12-15 with made-up replies, not with a real key; evidence: [.verify/2026-12-15-cardio/final/](.verify/2026-12-15-cardio/final/)
- [ ] Calorie target, deficit picker with risk warning — www/features.js
- [ ] Calorie tracker (daily balance and running total) — www/track.js
- [ ] Intermittent fasting mode, window reminders, outside-window warning — www/fasting.js, www/fastui.js
- [x] Strict fasting mode (Ultra-Health): blocks food logging outside the eating window — www/strictfast.js. Final grade 2026-12-09 PASS (early-morning "today" wording fixed). Evidence: [03:00 dark](.verify/2026-12-09-release/final/strict-fasting/0300-12to20-390-dark.png), [05:00 light](.verify/2026-12-09-release/final/strict-fasting/0500-20to04-390-light.png), [video](.verify/2026-12-09-release/final/strict-fasting/flow-0300-12to20-390-light.webm), [report](.verify/report.md)
- [ ] Supplements, food science — www/track.js, www/features.js

## Training
- [ ] Start a workout, discard current workout — www/ui.js, www/features.js
- [ ] Workout player: sets, rest timer with "Get ready" countdown — www/training.js, www/ui.js
- [ ] Add exercise mid-workout (warning past 6) — www/track.js
- [ ] Rest-day / already-trained warnings — www/smart.js
- [ ] Exercises & groups: create, edit, delete — www/exercises.js
- [ ] Equipment chips (gym/home, pull-up bar) — www/features.js
- [ ] Training days per week — www/smart.js
- [ ] Workout history and detail — www/training.js
- [ ] Warm-up — www/warm.js

## Cardio
- [x] Start activity (GPS route, intervals) — www/cardio.js. Android "today" map graded PASS 2026-12-09: [today map](.verify/2026-12-09-release/cardio-map/grader2/05-today-map.png), [video](.verify/2026-12-09-release/cardio-map/grader2/run1.mp4)
- [ ] Live activity, finish, very-short-activity prompt — www/cardio.js, www/features.js
- [x] Map fills the live 1:1 screen — www/cardio.js, test/e2e/livemap.test.js. Graded 2026-12-15; evidence: [.verify/2026-12-15-cardio/final/](.verify/2026-12-15-cardio/final/)
- [ ] Recording continues with the phone locked, in another app or with the app closed; spoken Run / Walk cues; lock screen shows distance and time; an interrupted activity comes back paused — www/bgtrack.js, CardioTrackPlugin.java, CardioTrackService.java, iPhone: StepSensorPlugin.swift (2026-12-15: Android graded in the browser and run on an emulator, evidence: [.verify/2026-12-15-cardio/final/](.verify/2026-12-15-cardio/final/). Stays unticked until tried on a real phone; iPhone never run)
- [x] Add a treadmill workout by hand (time, distance, speed, incline, calories, heart rate), edit and delete it: Train › Cardio › Add treadmill workout — www/treadmill.js, test/e2e/treadmill.test.js
- [ ] Route suggestions with your own key — www/routes.js, www/cardio.js
- [ ] Cardio rank and activity detail — www/cardio.js

## Progress
- [ ] Log weight (main button), weight trend chart — www/progress.js, www/more.js
- [ ] Body composition, goals, measurements — www/progress.js
- [ ] Blood pressure and glucose — www/more.js
- [x] Ranks, XP, rank gallery — www/themeui.js, www/rankscore.js, www/rankconfig.js. Design by rank: every rank keeps its gradients and stays readable in light and dark; the plain look has no gradients (graded 2026-12-09; e2e contrast check red because of a test bug, see report). Evidence: [today grid](.verify/2026-12-09-release/final/rank-gradients/grid-today.png), [discover grid](.verify/2026-12-09-release/final/rank-gradients/grid-discover.png), [video](.verify/2026-12-09-release/final/rank-gradients/flow-390-dark.webm), [report](.verify/report.md)

## More / Settings
- [ ] Profile (gear opens Settings) — www/more.js
- [ ] Units, notifications — www/ui.js, www/smart.js (2026-12-15: opening the app no longer jumps to Android's Alarms & reminders page)
- [x] AI photo key in Settings: shows which AI is used, opens the steps, removes the key — www/aifood.js; evidence: [.verify/2026-12-15-cardio/final/](.verify/2026-12-15-cardio/final/)
- [ ] Backup export / restore, auto backups — www/core.js, www/storage.js, www/qa.js
- [ ] Delete all data — www/ui.js
- [ ] License — www/ui.js

## Themes
- [ ] Light / dark / system mode, reduce effects, sound — www/themeui.js, www/themes.js
- [ ] Design by rank switch (Settings › Appearance) — www/themeui.js, www/themes.js
- [ ] Iron standard look, accent #e07a45 in dark — www/themes.js

## Changed in this release
- [x] Styled confirm sheets replace native confirm()/alert()/prompt() — www/confirm.js + callers — evidence: [.verify/2026-12-09-release/confirm-sheets/](.verify/2026-12-09-release/confirm-sheets/)
- [x] Calorie tracker — www/track.js — evidence: [.verify/2026-12-09-release/calorie-tracker-year/](.verify/2026-12-09-release/calorie-tracker-year/)
- [ ] Hierarchy pass: one main action per screen (Log weight, New exercise, Start activity, Log last night; chips) — www/progress.js, www/exercises.js, www/cardio.js, www/track.js, www/features.js, www/smart.js, www/more.js
- [x] Wheel ft/in and unit fix (lbs whole numbers, unit switch keeps value) — www/wheel.js, test/wheel.test.js — evidence: [.verify/2026-12-09-release/wheel-units/](.verify/2026-12-09-release/wheel-units/)
- [x] Plan reveal shows even with theme effects off — www/track.js — evidence: [.verify/2026-12-09-release/plan-reveal/](.verify/2026-12-09-release/plan-reveal/)
- [x] Iron accent #e07a45 (dark) — www/themes.js — evidence: [.verify/2026-12-09-release/iron-accent/](.verify/2026-12-09-release/iron-accent/)
- [x] "Get ready" days fix — www/track.js — evidence: [.verify/2026-12-09-release/get-ready-days/](.verify/2026-12-09-release/get-ready-days/)
- [x] Food delete sheet fix (food flow returns after Cancel/Delete) — www/addfood.js — evidence: [.verify/2026-12-09-release/food-delete-sheet/](.verify/2026-12-09-release/food-delete-sheet/)
- [x] Design by rank opt-in (onboarding + Appearance) — www/rankthemeob.js, www/themes.js, www/themeui.js — evidence: [.verify/2026-12-09-release/design-by-rank/](.verify/2026-12-09-release/design-by-rank/)
- Start-up wizard: optional "Ultra-Health Mode?" step (last step). Ultra-Health switch, plus a "Strict fasting window" switch shown only when Ultra-Health is on and fasting was chosen earlier. Both default off; Skip leaves both off; saved to the same settings (S.ultra.on, S.ultra.strict).

## One-way doors
| Action | What it does | How to test by hand | Status |
|---|---|---|---|
| Delete all data | Erases every workout, meal, setting | Settings › Delete all data › Cancel (nothing gone), then on a test phone Delete everything → onboarding shows | untested by user |
| Delete meal / dish / ingredient | Removes from My meals/dishes/ingredients | Food › My meals › delete › Cancel keeps it; Delete removes it, past logs unchanged | untested by user |
| Delete exercise / group | Removes custom exercise or group | Exercises & groups › edit › Delete › Cancel, then Delete | untested by user |
| Discard workout / exit workout | Loses logged sets | Start a workout, log a set, start another › Discard | untested by user |
| Discard short activity | Drops a cardio run under 20 m | Start activity, finish at once › Discard | untested by user |
| Abandon challenge | Loses challenge progress | Open a challenge › Abandon › Cancel, then Abandon | untested by user |
| Delete weigh-in / log entry | Removes a logged entry | Progress › weight entry › delete | untested by user |
| Backup import / restore | Overwrites this phone's data | Export first, then restore an older backup › Replace; check data | untested by user |
| Backup export / share | Sends all data out of the app | Settings › Backup › export; check the file | untested by user |
| AI photo/barcode (Anthropic API) | Sends food photo + your key to api.anthropic.com (costs money) | Set key, log one photo, check the result | untested by user |
| Barcode lookup (Open Food Facts) | Sends barcode to world.openfoodfacts.org | Scan a barcode | untested by user |
| Route suggestions (openrouteservice) | Sends location to api.openrouteservice.org | Turn on with key, request a route | untested by user |
| Map tiles (CARTO) | Loads map tiles for your area | Start an activity, check map | untested by user |
| Publish a new version | Pushing main builds RepWise and replaces the public download | Install the new APK over the old one, check your data is still there | user OK to publish 2026-12-15 |
