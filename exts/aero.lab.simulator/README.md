# AeroLab Simulator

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
