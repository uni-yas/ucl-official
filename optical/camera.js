// UCL's camera path, evaluated once per exposure. World units follow the master.
const {max,min,exp,sin,cos,tan,pow}=Math;
const lerp=(a,b,x)=>a+(b-a)*x;
const clamp=(a,b,t)=>max(0,min(1,(t-a)/(b-a)));
const S=(a,b,t)=>{const x=clamp(a,b,t); return x*x*(3-2*x)};
const E=(a,b,t)=>{const x=clamp(a,b,t);return x*x*x*(10+x*(6*x-15))};
const F=x=>exp(-x*x);
export function camera(u){
 const t=u+18.5, rise=E(20,26.38,t),shift=E(20.35,23.73,t);
 const dy=125.077749-198.072594;
 let span=17.3*pow(5.91,S(18.93,21.31,t))*pow(2.57,S(19.2,23.43,t));
 span*=pow(210.155498/(.29*17.3*5.91*2.57),.6*S(21.58,26.46,t)+.4*rise);
 span*=pow(1/.48,E(22.17,26.41,t));
 const trail=lerp(22.96*min(1.36,t-18.01)-3.74*F((t-18.68)/.41),27.05,S(19.03,19.47,t));
 let x=lerp(.5*sin(trail*.2),6,shift)-6.928203*F((t-20.96)/.89);
 let y=lerp(trail,dy,shift)-4.5*F((t-20.96)/.89);
 const arc=1-E(21.9,25.93,t);
 let pan=(.38-1.26*E(18.27,23.28,t)+.26*S(21.61,25.72,t))*arc;
 let pitch=(.44+.342*S(18.39,20.53,t))*(1-.61*S(20.83,24.64,t)-.39*E(23.52,26.31,t));
 let bank=pan+(-.24-.19*F((t-19.32)/.82)+.33*S(19.47,23.27,t))*arc;
 let focus=1-.012*S(18,19.6,t)-.071*F((t-20.56)/1.07)+.012*rise;
 let stop=(.035-.006*S(19.12,20.53,t))*(1-S(20.66,24.07,t));
 if(u>2.5){
  const take=S(2.5,3.97,u),wind=S(2.62,5.68,u),lock=E(5.72,8.21,u);
  const aimHi=E(3.66,5.75,u),steady=E(6.12,7.63,u);
  const zAim=lerp(59*aimHi+81*E(6.08,7.92,u),140,steady);
  const aperture=lerp(216+422*S(2.85,4.74,u),458,S(4.76,6.18,u));
  const enter=lerp(aperture,330,E(6.14,7.61,u))-10.8*S(7.81,8.38,u);
  const extent=enter*pow((210.155498/.205)/enter,E(8.14,9.89,u));
  const D=extent*(1+.031*S(9.85,11.06,u))*(1+.86*S(21,22.91,t));
  let dir=(-.85+1.68*wind+.4*S(5.68,7.73,u))*(1-lock);
  const a=lerp((.71-.14*F((u-4.03)/.67)+.32*aimHi)*(1-lock),.072*(1-S(7.89,9.66,u)),steady);
  let b=dir*(.52+.48*lock)-.16*F((u-4.64)/1.23);
  const roll=.19*F((u-6.82)/.405)*S(6.16,6.72,u);
  dir+=roll; b=lerp(b+roll,dir,steady);
  const dx=42*F((u-3.54)/.58), oy=-zAim*tan(a);
  const len=D+zAim/cos(a);
  x=lerp(x,6+dx*cos(dir)-oy*sin(dir),take);y=lerp(y,dy+dx*sin(dir)+oy*cos(dir),take);
  span=lerp(span,len,take);pan=lerp(pan,dir,take);bank=lerp(bank,b,take);
  pitch=lerp(pitch,a,take); focus=lerp(focus,(D+24*F((u-4.79)/.76)-45*F((u-6.27)/.62))/len,take);
  stop=lerp(stop,.023*(1-.58*lock),take);
 }
 return [x*.008,y*.008,span*.008,pitch,pan,bank,focus,stop];
}
