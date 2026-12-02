import {blend,clamp,wrap} from './driving.js';
import {swell} from './surface-view.js';
export const roles={
  c01:{name:'海绵宝宝',height:1.33,work:'work',job:'蟹堡王 · 做蟹堡'},
  c02:{name:'派大星',height:1.54,work:'service',job:'蟹堡王 · 服务员'},
  c03:{name:'章鱼哥',height:1.60,work:'takoyaki',job:'章鱼哥小摊 · 章鱼小丸子'},
  c04:{name:'蟹老板',height:1.67,work:'manager',job:'蟹堡王 · 巡查和监督'},
  c05:{name:'痞老板',height:.56,work:'stealth',job:'蟹堡王 · 秘密行动'},
};
export const venues=[
  {id:'restaurant',name:'蟹堡王',x:-46.5,z:-29.2,color:'#ff9e79'},
  {id:'takoyaki',name:'章鱼小丸子',x:9,z:-17,color:'#ffc282'},
  {id:'camp',name:'珊瑚烧烤营地',x:12,z:13,color:'#ffb67b'},
  {id:'festival',name:'泡泡音乐节',x:47,z:-7,color:'#d3a9ff'},
  {id:'sub',name:'潜艇码头',x:3,z:7,color:'#83e9ff'},
];
export const venueById=id=>venues.find(v=>v.id===id);
export const makeSub=(x,y,z,yaw)=>({x,y,z,yaw,vx:0,vy:0,vz:0,bank:0,spin:0,pitch:0});
export function stepSub(sub,input,dt,time,surface,floor,move){
  const {forward,turn,vertical,boost}=input;
  const speed=boost?19:12;
  sub.yaw=wrap(sub.yaw+turn*1.30*dt);
  sub.vx=blend(sub.vx,Math.sin(sub.yaw)*forward*speed,2.05,dt);
  sub.vz=blend(sub.vz,-Math.cos(sub.yaw)*forward*speed,2.05,dt);
  sub.vy=blend(sub.vy,vertical*(boost?12:8),2.4,dt);
  const px=sub.x+sub.vx*dt,pz=sub.z+sub.vz*dt,top=surface+swell(px,pz,time)-.89;
  const goal={x:px,z:pz,y:clamp(sub.y+sub.vy*dt,floor(px,pz)+.98,top)};
  const q=move(sub,goal,sub.yaw);
  if(Math.hypot(goal.x-q.x,goal.z-q.z)>.025){sub.vx*=.78;sub.vz*=.78;}
  if(Math.abs(goal.y-q.y)>.025||goal.y===top)sub.vy*=.78;
  sub.x=q.x;sub.y=q.y;sub.z=q.z;
  sub.bank=blend(sub.bank,-turn*.22,5,dt);sub.pitch=blend(sub.pitch,-sub.vy*.022,4,dt);
  sub.spin+=dt*(1.4+Math.hypot(sub.vx,sub.vz)*1.65);
  return sub;
}
const walks={
  c01:[[32,-22],[28,-21],[16,-21],[28,-21]],
  c02:[[18.5,-21.8],[24.5,-20.5],[31,-21.6],[23,-20.7]],
  c03:[[10.2,-17.4],[8.5,-17.5],[8.8,-16],[10.2,-16]],
  c04:[[-46.5,-29.5],[-43,-29.5],[-42,-27.8],[-45.5,-27.5]],
  c05:[[-51,-29.4],[-50.1,-28.8],[-49.2,-30.1],[-50.5,-30.6]],
};
export function residents(time,selected){
  return Object.entries(walks).filter(([id])=>id!==selected).map(([id,path],i)=>{
    const phase=time*.19+i*.61, step=Math.floor(phase), u=phase-step;
    const a=path[step%path.length], b=path[(step+1)%path.length], delta=clamp((u-.18)/.82,0,1);
    return {id,instanceId:'sandbox-'+id,x:a[0]+(b[0]-a[0])*delta,z:a[1]+(b[1]-a[1])*delta,
      yaw:Math.atan2(b[0]-a[0],b[1]-a[1]),height:roles[id].height,walkTime:time*.9,pace:u>.18?.80:0};
  });
}
