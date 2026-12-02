import {blend,clamp} from './driving.js';
import {swell} from './surface-view.js';
export const makeSwimmer=(x,y,z)=>({x,y,z,vx:0,vy:0,vz:0,stroke:0});
export function stepSwim(s,{forward,side,vertical,yaw,sprint,ascend,fins},dt,time,surface,floor,slide){
  const norm=Math.max(1,Math.hypot(forward,side));
  const top=surface+swell(s.x,s.z,time),atSurface=s.y>top-.65;
  const speed=(atSurface?4.1:sprint?10.5:6.2)*(fins?1.24:1);
  s.vx=blend(s.vx,(Math.sin(yaw)*forward+Math.cos(yaw)*side)*speed/norm,3.9,dt);
  s.vz=blend(s.vz,(-Math.cos(yaw)*forward+Math.sin(yaw)*side)*speed/norm,3.9,dt);
  const target=vertical<0?-10.6:vertical>0||ascend?(sprint?17:12):atSurface?(top-.16-s.y)*3:.11;
  s.vy=blend(s.vy,target,3.3,dt);
  const x=s.x+s.vx*dt,z=s.z+s.vz*dt;
  const limit=surface+swell(x,z,time)+.12;
  const end={x,z,y:clamp(s.y+s.vy*dt,floor(x,z)+.46,limit)};
  const pos=slide(s,end);
  s.x=pos.x;s.y=Math.max(pos.y,floor(pos.x,pos.z)+.46);s.z=pos.z;
  if(s.y>=limit-.009&&s.vy>0)s.vy*=.28;
  s.stroke+=dt*(.6+.26*Math.hypot(s.vx,s.vy,s.vz));
  return atSurface;
}
