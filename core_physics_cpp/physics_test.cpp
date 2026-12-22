#include "aerodynamics.hpp"
#include <cassert>
int main() {
    double s[9]={0,1.55,0,0,0,0,0,0,1};
    double p[6]={65000,240000,62,235,125,.022};
    for(int i=0;i<1200;i++) aero_step(s,p,1./120,1,.18,0,0,0,0,9.81,0);
    assert(s[0]>0 && s[3]>0 && s[8]<1);
}
