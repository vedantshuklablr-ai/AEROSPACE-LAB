# AeroLab Simulator

## Digital twin and synthetic sensors

This update targets Isaac Sim 6.x with RTX rendering, Replicator and the
`isaacsim.sensors.experimental.rtx` / `isaacsim.sensors.rtx.nodes` extensions.
The physics estimates use equivalent-box inertia, tire/airfield friction,
quasi-steady lift and drag, and a decaying crosswind. They require calibration
against measured airframe and wheel data. Wheels are fixed collision proxies.

1. Stop the timeline. Build Factory + Airfield and spawn an aircraft.
2. Under Digital Twin Sensors, toggle Chase RGB, Cockpit RGB and RTX LiDAR.
   Create LiDAR while stopped. Enable IMU for body-frame specific force,
   angular velocity and attitude.
3. Play the timeline and select Auto Mission or Manual. Crosswind Gust
   introduces a transient lateral wind.
4. Start CSV Recording for physics telemetry. CSVs are written to
   `demo_logs/` under the extension root. Set `AEROLAB_LOG_DIR` to use a
   different writable directory.
5. Enable Labeled Capture with at least one RGB camera enabled. Each rendered
   update writes RGB PNGs, segmentation arrays, available LiDAR points and
   JSON metadata to `demo_logs/snapshots/<session>/<frame>/`. The JSON includes
   semantic ID mappings, IMU and telemetry. Disable capture to stop writing.

Rendering and physics use different clocks. Snapshots contain the latest
available render products and physics readings, so they are not guaranteed
to be hardware-synchronized. RTX sensors require a playing timeline and
supported renderer. Capturing every frame can consume substantial disk space.
These integrations require live validation in Isaac Sim.

Procedural Isaac Sim operations extension with a high-bay factory, assembly
animation, runway, tower, taxiways and three civilian aircraft models. The
previous UAV, CubeSat docking and CSV controls remain available in the panel.

## Load in Isaac Sim

1. Install NVIDIA Isaac Sim with a supported RTX GPU and open a Z-up USD stage
   with `metersPerUnit = 1`. Use a stage with at most one PhysicsScene.
2. In Window > Extensions, add the parent `exts` directory to the extension
   search paths and enable `aero.lab.simulator`.
3. With the timeline stopped, click **Build Factory + Airfield**.
4. Select **Jet Trainer**, **Twin-Prop**, or **eVTOL**, then click
   **Spawn Selected Aircraft**.
5. Select **Earth**, then **AUTO MISSION**. Press Play on the timeline.
6. Toggle the assembly line to animate the gantry, inspection arm and
   station progression. Use the roof cutaway to inspect the bay.
7. Choose ATC Tower, Chase Cam or Cockpit in Camera View. Select Free to
   restore the previous viewport camera.

For manual flight select **MANUAL (WASD)**. W/S pitch, A/D bank, Q/E yaw,
Space/Shift increase/decrease throttle and B applies ground braking.
Crosswind Gust injects a short lateral disturbance. Keep the viewport focused
for keyboard input.

Stop the timeline before spawning another aircraft or resetting. Reset All
removes the extension-owned `/World/AeroLab/Operations` subtree from the
current edit target. Save the stage if you want to keep generated content.

## Simulation scope

The aircraft are procedural civilian models. The flight controller uses
approximate lift, drag, thrust, attitude feedback and waypoint guidance for
visual simulation. It is not a validated flight dynamics model. Mission
performance depends on the PhysX timestep, scene collisions and tuning.
The generated aircraft and factory equipment require live testing in Isaac
Sim before relying on the automated takeoff and landing sequence.

The source was syntax-checked using Python 3.12. Isaac Sim was unavailable
during development, so the Kit UI and live physics behavior remain unverified.
