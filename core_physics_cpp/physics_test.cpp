#include "aerodynamics.hpp"
#include <cmath>
#include <limits>

int main() {
    double state[9]={0,1.55,0,0,0,0,0,0,1};
    const double params[6]={65000,240000,62,235,125,.022};
    for(int i=0;i<1200;i++) aero_step(state,params,1./120,1,.18,0,0,0,0,9.81,0);
    if(!(state[0]>0 && state[3]>0 && state[8]<1)) return 1;
    for(double value:state) if(!std::isfinite(value)) return 2;
    state[0]=std::numeric_limits<double>::quiet_NaN();
    state[1]=1.55;state[2]=0;state[3]=0;state[4]=0;state[5]=0;state[6]=0;state[7]=0;state[8]=1;
    aero_step(state,params,1./120,0,0,0,0,0,0,9.81,0);
    for(double value:state) if(!std::isfinite(value)) return 3;
    if(state[0]!=0) return 4;
    aero_step(state,params,1./120,std::numeric_limits<double>::quiet_NaN(),0,0,0,0,0,9.81,0);
    for(double value:state) if(!std::isfinite(value)) return 5;
    return 0;
}

