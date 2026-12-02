export const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
export const blend = (a,b,k,dt) => a+(b-a)*(1-Math.exp(-k*dt));
export const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
export const heading = (x,z) => Math.atan2(x,-z);
export const circuit = [[30,-14],[20,-14.6],[14,-11],[13,-5],[17,.2],[25,1.8],[33,.2],[37,-4],[37,-10],[34,-13],[30,-14]];
export const gates = [1,2,3,4,5,6,7,8,9,10].map(i => {
  const [x,z]=circuit[i], a=circuit[i-1], b=circuit[i+1] || circuit[1];
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  return {x,z,dx:(b[0]-a[0])/len,dz:(b[1]-a[1])/len,width:2.8};
});
export const landmarks = [
  {id:'pineapple',name:'菠萝屋',x:32.8,z:-26.25,color:'#ffe876'},
  {id:'restaurant',name:'蟹堡王',x:-47.5,z:-29.7,color:'#ff9e79'},
  {id:'school',name:'泡芙驾校',x:46.3,z:-23.2,color:'#93d7ff'},
  {id:'drift',name:'漂移场',x:24,z:-6.5,color:'#eafe69'},
];
export const startBoat = () => ({x:32,z:-18.8,yaw:-Math.PI/2,vx:0,vz:0,steer:0,slip:0,speed:0,spin:0,bank:0,nitro:100,boosting:false});
const extraRoads = [
  [2.05,[[43,-20],[37,-19.9],[31,-20.4],[23,-20.55],[14.6,-21],[8.3,-22],[2.6,-20.9],[-3.35,-21.45],[-7.8,-23.2],[-13.0,-25.2],[-19.6,-26.3],[-26.1,-27.36],[-33.5,-27.8],[-39.6,-27.6],[-46.4,-30.1],[-52,-30.4]]],
  [1.50,[[43,-20],[43.4,-24.6],[44.7,-28.2],[46.8,-30.75],[48,-35],[49.3,-37.8]]],
  [1.60,[[29,-20.5],[29.8,-17.4],[30,-14]]],
];
export function prepareRoads(lanes,sample) {
  lanes.push(...extraRoads.map(([w,p])=>sample(p,w)), sample(circuit,2.70));
}
const apron = (x,z) => Math.hypot(Math.max(0,14-x,x-36),Math.max(0,-13-z,z-.6));
function edge(x,z,points) {
  let best=Infinity;
  for (let i=1;i<points.length;i++) {
    const [a,b]=[points[i-1],points[i]], vx=b[0]-a[0],vz=b[1]-a[1];
    const t=clamp(((x-a[0])*vx+(z-a[1])*vz)/(vx*vx+vz*vz),0,1);
    best=Math.min(best,Math.hypot(x-a[0]-vx*t,z-a[1]-vz*t));
  }
  return best;
}
export const reserve = (x,z,margin=0) => apron(x,z)<5+margin || extraRoads.some(([w,p])=>edge(x,z,p)<w+1.4+margin);
export function grade(x,z,natural) {
  const t=clamp((apron(x,z)-1)/6,0,1);
  return -.13+(natural+.13)*t*t*(3-2*t);
}

export function stepBoat(boat,input,dt,onRoad,canMove) {
  let {x,z,yaw,vx,vz}=boat;
  const {throttle,turn,handbrake}=input;
  const f=Math.sin(yaw),g=-Math.cos(yaw),r=-g,s=f;
  let forward=vx*f+vz*g, lateral=vx*r+vz*s;
  const speed=Math.hypot(vx,vz), drifting=handbrake && Math.abs(forward)>3.7;
  boat.steer=blend(boat.steer,turn,13,dt);
  if (Math.abs(forward)>.12) {
    const sensitivity=drifting?1.93:1.46;
    yaw=wrap(yaw+boat.steer*sensitivity*Math.sign(forward)*clamp(Math.abs(forward)/3.7,0,1)*dt);
  }
  const braking=throttle!==0 && forward*throttle<-.45;
  const boosting=!!input.nitro&&throttle>0&&!handbrake&&!braking&&boat.nitro>0;
  boat.nitro=clamp(boat.nitro+(boosting?-31:handbrake||input.nitro?0:(boat.refill??7))*dt,0,100);
  boat.boosting=boosting;
  const power=braking?19:throttle>0?(boosting?28:9.7):5.6;
  const maximum=boosting?(onRoad?31:20):onRoad?15.0:9.3;
  forward+=throttle*power*dt*(braking?1:clamp(1-Math.abs(forward)/(throttle<0?5.6:maximum),0,1));
  forward*=Math.exp(-(drifting?.37:handbrake?5:throttle?.19:.83)*dt);
  if(!boosting && Math.abs(forward)>maximum) forward*=Math.exp(-dt*.55);
  lateral*=Math.exp(-(drifting?1.45:onRoad?11:7.8)*dt);
  // Preserve the old heading's momentum as the body turns: this creates controllable slip.
  vx=forward*f+lateral*r; vz=forward*g+lateral*s;
  let hit=false;
  const nx=x+vx*dt,nz=z+vz*dt;
  if(canMove(nx,nz,yaw)) { x=nx;z=nz; }
  else {
    hit=speed>1.7;
    if(canMove(nx,z,yaw)) {x=nx;vx*=.61;vz*=.09;}
    else if(canMove(x,nz,yaw)) {z=nz;vz*=.61;vx*=.09;}
    else { vx*=-.18; vz*=-.18; yaw=boat.yaw; }
  }
  const slip=wrap(heading(vx,vz)-yaw);
  Object.assign(boat,{x,z,yaw,vx,vz,slip,speed:Math.hypot(vx,vz),spin:boat.spin+forward*dt/.33,
    bank:blend(boat.bank,-boat.steer*clamp(speed/12,0,1)*.105,7,dt)});
  return {hit,boosting,sliding:forward>3.35&&boat.speed>4.15&&Math.abs(slip)>.15&&Math.abs(slip)<1.28};
}

export const createRun = () => ({elapsed:0,index:0,score:0,chain:0,peak:0,idle:0,done:false,penalties:0,hitCooldown:0});
export function demoInput(boat,gate){
  const distance=Math.hypot(boat.x-gate.x,boat.z-gate.z);
  const error=wrap(heading(gate.x+gate.dx*.75-boat.x,gate.z+gate.dz*.75-boat.z)-boat.yaw);
  const target=distance>5?8:6;
  const handbrake=Math.abs(error)>.14&&boat.speed>4.3&&boat.speed<8.5;
  return {throttle:boat.speed<target?1:boat.speed>target+.5?-.5:0,turn:clamp(error*(handbrake?1.20:2.15),-1,1),handbrake};
}
export function updateRun(run,boat,old,result,dt) {
  if(run.done) return;
  run.elapsed+=dt; run.hitCooldown=Math.max(0,run.hitCooldown-dt);
  if(result.hit && !run.hitCooldown) {
    run.chain=0;run.penalties++;run.score=Math.max(0,run.score-45);run.hitCooldown=.75;
  }
  const gate=gates[run.index];
  const advancing=gate&&(boat.x-old.x)*(gate.x-old.x)+(boat.z-old.z)*(gate.z-old.z)>0;
  if(result.sliding && advancing && edge(boat.x,boat.z,circuit)<3.65 && !run.hitCooldown) {
    run.chain+=dt; run.idle=0;run.peak=Math.max(run.peak,run.chain);
    run.score+=boat.speed*Math.abs(boat.slip)*14*(1+Math.min(2,run.chain*.52))*dt;
  } else if ((run.idle+=dt)>.48) run.chain=0;
  if(gate) {
    const a=(old.x-gate.x)*gate.dx+(old.z-gate.z)*gate.dz;
    const b=(boat.x-gate.x)*gate.dx+(boat.z-gate.z)*gate.dz;
    if(a<=0 && b>0) {
      const t=-a/(b-a), x=old.x+(boat.x-old.x)*t-gate.x,z=old.z+(boat.z-old.z)*t-gate.z;
      if(Math.abs(x*gate.dz-z*gate.dx)<gate.width) run.index++;
    }
  }
  run.done=run.index===gates.length || run.elapsed>=65;
}
