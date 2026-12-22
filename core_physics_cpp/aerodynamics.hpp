#pragma once
#include <algorithm>
#include <cmath>

// State: x,y,z,speed,vertical,heading,pitch,bank,fuel (metres, seconds, radians).
// Parameters: mass kg, thrust N, stall m/s, cruise m/s, wing area m², Cd0.
extern "C" inline void aero_step(double* s, const double* p, double dt,
    double throttle, double pitchCmd, double bankCmd, double yawCmd,
    double windX, double windZ, double gravity, int brake) {
    if (!s || !p || !(dt > 0 && dt <= .05) || !std::isfinite(p[0]) ||
        !std::isfinite(p[1]) || !std::isfinite(p[2]) || !std::isfinite(p[3]) ||
        !std::isfinite(p[4]) || !std::isfinite(p[5]) || p[0] <= 0 || p[2] <= 0) return;
    constexpr double defaults[9]={0.,1.55,0.,0.,0.,0.,0.,0.,1.};
    for (int i=0;i<9;i++) if (!std::isfinite(s[i])) s[i]=defaults[i];
    if (!std::isfinite(throttle)) throttle=0.;
    if (!std::isfinite(pitchCmd)) pitchCmd=0.;
    if (!std::isfinite(bankCmd)) bankCmd=0.;
    if (!std::isfinite(yawCmd)) yawCmd=0.;
    if (!std::isfinite(windX)) windX=0.;
    if (!std::isfinite(windZ)) windZ=0.;
    if (!std::isfinite(gravity)) gravity=9.81;
    const auto clamp = [](double x, double a, double b) { return std::clamp(x,a,b); };
    const auto move = [](double x,double target,double rate,double t) {
        return x+std::clamp(target-x,-rate*t,rate*t);
    };
    const double speed=s[3], stall=p[2], g=std::max(0.,gravity);
    const bool ground=s[1] <= 1.55 && s[4] <= 0;
    const double thrust=clamp(throttle,0,1)*p[1]*(s[8]>0 ? 1 : 0);
    const double drag=.5*1.225*speed*speed*p[4]*(p[5]+.035)/p[0]+(ground?.22:.0);
    const double maxLift=p[0]*9.81*(speed/stall)*(speed/stall);
    s[3]=clamp(speed+(thrust/p[0]-drag-(brake&&ground?4.:0.))*dt,0,p[3]*1.5);
    s[6]=move(s[6],clamp(pitchCmd,-.3,.3),1.1,dt);
    s[7]=move(s[7],ground?0:clamp(bankCmd,-.85,.85),1.5,dt);
    const double turn=ground ? clamp(yawCmd,-.65,.65)*std::min(1.,s[3]/5)
        : g*std::tan(s[7])/std::max(stall,s[3])+clamp(yawCmd,-.65,.65)*.12;
    s[5]=std::atan2(std::sin(s[5]+turn*dt),std::cos(s[5]+turn*dt));
    s[0]+=(std::cos(s[5])*s[3]+windX)*dt;
    s[2]+=(std::sin(s[5])*s[3]+windZ)*dt;
    if (!ground || (s[3]>=stall*1.18 && s[6]>.09)) {
        const double target=std::sin(s[6])*s[3];
        const double accel=clamp((target-s[4])*2,-7,7);
        const double bankFactor=std::max(.2,std::cos(s[7]));
        const double lift=clamp(p[0]*(g+accel)/bankFactor,-maxLift,maxLift);
        s[4]+=(lift*bankFactor/p[0]-g)*dt;
        s[1]+=s[4]*dt;
        if(s[1]<=1.55){s[1]=1.55;s[4]=0;s[6]=0;s[7]=0;}
    } else {s[1]=1.55;s[4]=0;}
    s[8]=clamp(s[8]-clamp(throttle,0,1)*dt/7200,0,1);
}

