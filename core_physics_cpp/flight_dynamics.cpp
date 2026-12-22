#include "aerodynamics.hpp"
// A concrete exported symbol for native and WebAssembly builds.
extern "C" void aero_step_export(double* s,const double* p,double dt,double throttle,
    double pitch,double bank,double yaw,double wx,double wz,double gravity,int brake) {
    aero_step(s,p,dt,throttle,pitch,bank,yaw,wx,wz,gravity,brake);
}
