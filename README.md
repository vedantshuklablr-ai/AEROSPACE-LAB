# AeroLab aerospace operations simulator

AeroLab is a browser-based 3D airport and maintenance operations demo. Its
aviation workstation includes an approximate, procedural BLR-inspired airport
with parallel runways, two garden-style terminals, taxiways, aprons, cargo,
parking, an ATC tower, civilian MRO hangars, moving demo aircraft and ground
vehicles, and a five-aircraft simulation fleet. The airport plan is illustrative,
not surveyed or intended for navigation.
The Three.js assets are included locally, so the site does not need Isaac Sim,
an NVIDIA GPU, a build server, or external assets to start.

**Airport identity:** Kempegowda International Airport · Bengaluru · BLR / VOBL

**Live site:** [browserdemo-theta.vercel.app](https://browserdemo-theta.vercel.app/)

## Open the browser simulation

The Vercel-ready site is in [browser_demo](browser_demo/). Open
browser_demo/index.html in Chrome, or start a local web server from that
folder:

~~~powershell
python -m http.server 8000
~~~

Open [http://localhost:8000](http://localhost:8000). Use the `OPS` drawer to
service and dispatch an aircraft. `AUTO MISSION` handles the runway circuit
and return to bay; `MANUAL` enables keyboard flight controls. `HUD +` opens
telemetry and tower traffic. The browser simulation does not require a backend
and makes no request at startup.

The original maintained source is
[aero.lab.simulator/browser_demo](aero.lab.simulator/browser_demo/). Refresh
the Vercel folder after source edits with
python tools/sync_browser_demo.py.

## Deploy on Vercel

### Vercel CLI

Install Node.js and the Vercel CLI, sign in, then from this repository run:

~~~powershell
npm install --global vercel
vercel login
vercel --cwd browser_demo
~~~

For a production deployment, run vercel --cwd browser_demo --prod.

### Vercel dashboard

Import the GitHub repository
[vedantshuklablr-ai/AEROSPACE-LAB](https://github.com/vedantshuklablr-ai/AEROSPACE-LAB)
in Vercel. Set **Root Directory** to browser_demo, framework preset to
**Other**, and leave build and output commands empty. Deploy the project.
Vercel then gives the site a public *.vercel.app address.

## Optional C++17 flight engine

The browser demo uses the JavaScript engine in browser_demo/dynamics.js
immediately. core_physics_cpp/ contains the matching reduced-order C++17
engine with an Emscripten export.

Native test build with CMake:

~~~powershell
cmake -S core_physics_cpp -B build/physics
cmake --build build/physics --config Release
ctest --test-dir build/physics -C Release --output-on-failure
~~~

To produce WebAssembly when Emscripten is installed:

~~~powershell
emcmake cmake -S core_physics_cpp -B build/wasm
cmake --build build/wasm --config Release
~~~

The export is aero_step_export in core_physics_cpp/flight_dynamics.cpp.
The browser fallback and native code use SI units and the same fleet
parameters. The C++ module is optional for static site hosting.

## Optional Java 17 ATC scheduler

The standalone Java example models three service bays and a single-runway
clearance queue:

~~~powershell
New-Item -ItemType Directory -Force build/java | Out-Null
javac -d build/java atc_backend_java/src/aerolab/atc/AircraftState.java atc_backend_java/src/aerolab/atc/CrewDispatchService.java atc_backend_java/src/aerolab/atc/ATCScheduler.java
java -cp build/java aerolab.atc.ATCScheduler
~~~

The hosted browser site runs its own local JavaScript operations scheduler.
The Java sample is not a network service and the browser does not call it.

## Analyze exported flight telemetry

Python 3.10 or later is recommended:

~~~powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r analytics_python/requirements.txt
python analytics_python/analyze_flight_logs.py path\to\exported.csv --out analysis_output
~~~

The analyzer always writes flight_curves.svg and flight_test_report.json. It
also writes flight_curves.png when Matplotlib is installed. Its PASS result
means a log passed the configurable demonstration thresholds, not that an
aircraft is certified for flight.

## Run the browser checks

With Node.js:

~~~powershell
node browser_demo/test-browser.js
node browser_demo/test-operations.js
node browser_demo/test-flight.js
~~~

## Project layout

~~~text
browser_demo/                    Vercel deploy root and static website
aero.lab.simulator/browser_demo/ maintained browser demo source
core_physics_cpp/                C++17 reduced-order flight dynamics
atc_backend_java/                Java 17 ATC and service example
analytics_python/                CSV plots and threshold report
tools/sync_browser_demo.py       refreshes Vercel static folder
exts/aero.lab.simulator/         Isaac Sim extension
~~~

The browser physics are an educational approximation. They do not connect to
Isaac Sim, PhysX, PX4, ArduPilot, or real aircraft hardware.
