# AeroLab browser command center

The current Vercel production deployment is
[browserdemo-theta.vercel.app](https://browserdemo-theta.vercel.app/).

This static Three.js application runs in a current Chrome browser and deploys
on Vercel without a build step. Three.js is bundled in `vendor/`, so it
does not load packages or contact a CDN at runtime.

## Run on your computer

Open `index.html` in Chrome. For a local web-server preview, from this
folder run:

```powershell
python -m http.server 8000
```

Then visit [http://localhost:8000](http://localhost:8000).

## Fly

The scene starts with three parked aircraft. Select an aircraft, click
`Dispatch crew`, wait 12 simulated seconds, and click `Service status` to
clear it. Press `AUTO MISSION` to taxi, take off, fly a circuit, land, and
return to a warehouse bay. The active aircraft's dropdown follows the fleet.

Click `Manual` for manual input once the cleared aircraft has started its
mission. Manual control takes over at takeoff. Use W/S for pitch, A/D for
bank, Q/E for yaw, Space/Shift for throttle, and B for wheel brakes. Choose
Free Orbit, Hangar Bay Walkthrough, ATC Tower Glass View, Chase Cam, Cockpit
FPV, Wingtip / Gear-Cam, or Runway Threshold Spotter. Use the on-screen
numbered buttons or keys 1–7 to switch views. Drag to orbit, shift-drag to
pan, and scroll to zoom in Free Orbit.

The Airfield & Weather panel changes the scene lighting and gravity preset.
`Trigger crosswind gust` changes the simulated wind. The telemetry panel
shows speed, altitude, attitude, fuel, phase, runway use, ATC queue, and radio
messages. Export telemetry as CSV for the Python analysis script.

The scene uses generated canvas surface maps, a PMREM environment map, a
procedural sky and local geometry for the runway, warehouse, fleet and ground
equipment. It does not load external images or models.

## Vercel

This folder can be set as the Vercel project's Root Directory. Select
`browser_demo`, leave the framework preset as Other, and leave the build and
output commands empty. Vercel serves `index.html` as a static site. The
top-level `browser_demo/` folder is a deployment mirror for this nested
source. After changing source files, run
`python tools/sync_browser_demo.py` from the repository root before pushing.

## Checks

With Node.js installed, run these from this folder:

```powershell
node test-browser.js
node test-operations.js
node test-flight.js
```

The auto-mission and aircraft aerodynamics are educational, reduced-order
simulations. They do not connect to Isaac Sim, PhysX, a real flight controller,
or an aircraft.
