# AEROSPACE-LAB

A procedural aerospace factory and airfield lab for NVIDIA Isaac Sim.
The extension includes civilian aircraft operations, UAV and CubeSat
controllers, digital-twin physics estimates, synthetic sensors and telemetry.

## View in a browser

- [Project website](https://vedantshuklablr-ai.github.io/AEROSPACE-LAB/)
- [Interactive CubeSat docking demo](https://vedantshuklablr-ai.github.io/AEROSPACE-LAB/docking.html)
- [Factory and airfield concept preview](exts/aero.lab.simulator/scene-preview.svg)
- [Browse the Python source](exts/aero.lab.simulator/aero/lab/simulator/)

The browser demo runs a standalone JavaScript docking simulation. The
factory preview is an illustration. The full USD scene, PhysX simulation,
RTX sensors and control panel require Isaac Sim.

If the website is unavailable, enable GitHub Pages in repository Settings
→ Pages → Deploy from a branch → `main` → `/docs` → Save. GitHub publishes
the site after its deployment completes. The repository must be eligible
for Pages.

## Download the project

On GitHub, select Code → Download ZIP, then extract it. Alternatively,
clone it in a terminal.

```bash
git clone https://github.com/vedantshuklablr-ai/AEROSPACE-LAB.git
cd AEROSPACE-LAB
```

## Open the browser demo locally

Open `docs/docking.html` in Chrome, Edge or Firefox. Press Play.
The separate source files for the demo are in
`exts/aero.lab.simulator/browser_demo/`.

To serve the website from a terminal, run this from the project root.

```bash
python -m http.server 8000 --directory docs
```

Then visit [http://localhost:8000](http://localhost:8000).
On Windows, use `py` in place of `python` if needed.

## Run the full project in Isaac Sim

1. Install [NVIDIA Isaac Sim](https://docs.isaacsim.omniverse.nvidia.com/latest/installation/download.html)
   on a supported RTX system. The synthetic sensor code targets Isaac Sim 6.x.
2. Open a Z-up USD stage with metersPerUnit set to 1 and at most one PhysicsScene.
3. In Window → Extensions, add the full path to the project's `exts` folder
   to Extension Search Paths and enable `aero.lab.simulator`.
4. With the timeline stopped, open AeroLab Control Panel and select
   Build Factory + Airfield. Choose an aircraft and select Spawn Selected Aircraft.
5. Select Earth and Auto Mission, then press Play. Toggle the assembly line
   or select Manual (WASD) as desired.

See the [extension guide](exts/aero.lab.simulator/README.md) for sensor
controls, logging, cameras and manual flight keys.

### Launch from the terminal

From the Isaac Sim installation directory, replace the path below with your
absolute project path.

Windows PowerShell

```powershell
.\isaac-sim.bat --ext-folder "C:\path\to\AEROSPACE-LAB\exts" --enable aero.lab.simulator
```

Linux

```bash
./isaac-sim.sh --ext-folder /path/to/AEROSPACE-LAB/exts --enable aero.lab.simulator
```

## Sensor datasets

Enable Chase RGB or Cockpit RGB and optionally RTX LiDAR and IMU in the
panel. Enable Labeled Capture to export PNGs, segmentation arrays, LiDAR
arrays when available and JSON metadata. Start CSV Recording for flight
telemetry. Outputs go to `demo_logs/` under the extension root by default.
Set `AEROLAB_LOG_DIR` to a writable directory to change the destination.
Render and physics samples may have different timestamps.

## Project layout

```text
docs/                         Browser website and standalone docking demo
exts/aero.lab.simulator/
  config/extension.toml       Kit extension configuration
  aero/lab/simulator/         Builders, controllers, sensors and panel
  browser_demo/               JavaScript demo source
  scene-preview.svg           Factory layout illustration
```

## Validation and limitations

Python syntax was checked. Live Isaac Sim rendering, sensor capture and
flight dynamics still require testing on an installed Isaac Sim system.
Aerodynamic coefficients and inertia are estimates for visualization and
training experiments. Calibrate them before engineering use.
