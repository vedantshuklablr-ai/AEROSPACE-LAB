# AeroLab browser simulator

[Open the live AeroLab site](https://browserdemo-theta.vercel.app/). The static
Three.js app runs in modern browsers and ships its Three.js build locally. Its
original, procedural airport scene is inspired by the two-runway layout and
garden-terminal identity of Kempegowda International Airport (BLR/VOBL). The
site geometry and building placement are illustrative, not surveyed or suitable
for navigation. Use `OPS` for airport locations and simulation controls,
`BLUEPRINT` for the pannable/zoomable 2D schematic, and `OVERVIEW` for a wide
aerial camera. The location list focuses the camera on terminals, runways,
taxiways, parking, the tower, MRO hangars, cargo and other airport areas.

Passenger demonstration aircraft and service vehicles move on local loops;
terminal bridges animate slightly. These are visual effects, not airport
operations or air-traffic control. Day, dusk and night lighting, plus low,
medium and high rendering quality, are available in Airfield & weather.
`HUD +` reveals flight telemetry and tower traffic. The header reports frame
rate and rendered triangles, and resolution adapts after sustained slow frames.

## Flight and airfield controls

In Ops, select one of five types, dispatch the ground crew, wait 12 simulated
seconds, then use `MRO release` to clear the aircraft. `AUTO MISSION` runs
`BAY SERVICE → PUSHBACK → TAXI → ATC CLEARED → TAKEOFF → CLIMB → CRUISE →
APPROACH → LANDING → ROLLBACK TO BAY`. Select `MANUAL` to take over at takeoff:
W/S pitch, A/D bank, Q/E yaw, Space/Shift throttle, B brakes. Camera presets
are available from the controls and number keys 1–7. Lighting, graphics quality,
gravity and crosswind controls are in Airfield & weather. Gantry Crane toggles
the animated overhead crane.

The local simulator has no backend dependency and makes no network requests
on startup. `ENGINE: LOCAL REAL-TIME` stays active by default. The optional
backend section only checks `/health` after you select a backend and press
`Connect`. It expects an HTTP bridge at the URL you enter; the included C++
library, Java scheduler and Python analyzer are command-line tools, not HTTP
servers. A failed connection is caught and the browser simulation continues
locally. Bridge routes are `/api/physics/step`, `/api/atc/state`, and
`/api/analytics/report` according to the selected backend.

Click `Export CSV + safety report` after telemetry has started. It downloads
the browser CSV and a `flight_test_report_*.json` containing finite-value,
time-order, speed, bank and altitude checks.

## Run locally

Open `index.html` in Chrome, or serve this folder with Python:

```powershell
python -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000). Vercel uses the
top-level `browser_demo/` mirror as its static root. From the repository root,
refresh it after source changes with:

```powershell
python tools/sync_browser_demo.py
```

## Companion backends

Build and run the C++17 physics test from the repository root:

```powershell
cmake -S core_physics_cpp -B build/physics
cmake --build build/physics --config Release
ctest --test-dir build/physics -C Release --output-on-failure
```

Compile and run the Java 17 runway queue and crew dispatch demo:

```powershell
New-Item -ItemType Directory -Force build/java | Out-Null
javac -d build/java atc_backend_java/src/aerolab/atc/AircraftState.java atc_backend_java/src/aerolab/atc/CrewDispatchService.java atc_backend_java/src/aerolab/atc/ATCScheduler.java
java -cp build/java aerolab.atc.ATCScheduler
```

Analyze a CSV downloaded from the browser:

```powershell
python analytics_python/analyze_flight_logs.py path\to\aerolab_export.csv --out analysis_output
```

The analyzer writes `flight_test_report.json` and `flight_curves.svg`. If
Matplotlib is installed, it also writes `flight_curves.png`. A passing report
only means the log fits the configured demo limits; it does not certify a
flight or airframe.

## Checks

With Node.js installed, run these from this folder:

```powershell
node test-browser.js
node test-operations.js
node test-flight.js
```

The browser flight model is a reduced-order educational simulation. It does
not connect to Isaac Sim, PhysX, PX4, ArduPilot, or real aircraft hardware.
