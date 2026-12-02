import {decodeModels,prefetchModels} from '../underwater/models.js';
import {blend,clamp,wrap,heading,circuit,gates,startBoat,stepBoat,createRun,updateRun,demoInput,prepareRoads,reserve,grade} from './driving.js';
import {createRenderer} from './renderer.js';
import {swell,surfaceShader} from './surface-view.js';
import {makeSwimmer,stepSwim} from './swimming.js';
import {createWallet} from './economy.js';
import {roles,venues,venueById,makeSub,stepSub,residents} from './district.js';
import {destinations,waypointReading} from './navigation.js';
import {buildRail,boardRail,stepRail,railPose,carSpacing} from './rail.js';

const $=id=>document.getElementById(id);
const hud=$('hud'),canvas=$('view'),map=$('map'),mapCtx=map.getContext('2d');
const menu=$('mode-menu'), menuOpen=$('mode-open');
const menuCategories=[...menu.querySelectorAll('[data-category]')];
const menuPanels=[...menu.querySelectorAll('[data-menu-panel]')];
const waypointPicker=$('waypoint-picker'),waypointClear=$('waypoint-clear'),waypointHUD=$('waypoint');
let waypoint=null;
for(const point of destinations)waypointPicker.add(new Option(point.name,point.id));
function selectMenuCategory(category){
  for(const button of menuCategories)button.setAttribute('aria-pressed',String(button.dataset.category===category));
  for(const panel of menuPanels)panel.hidden=panel.dataset.menuPanel!==category;
}
const diveQuery=new URLSearchParams(location.search);
const embeddedDive=window.parent!==window&&diveQuery.get('from')==='surface';
const diveBoot=diveQuery.get('boot');
let diveControls=!embeddedDive;
function notifySurface(type){
  if(embeddedDive)window.parent.postMessage({type,boot:diveBoot},location.origin);
}
const keys=new Set(), camera={x:0,y:0,z:0,yaw:0,pitch:0};
const spawn={x:33.15,z:-20.62,yaw:-Math.PI/2};
const player={id:'c01',height:1.33,walkTime:0,pace:0,...spawn};
const game={boat:startBoat(),player,particles:[],run:null};
let ride=null,railEntry=null;
const shop={x:-46.5,z:-29.2};
const delivery={x:30.4,z:-21.1};
const rivals=[['珊迪',520],['泡芙老师',300],['派大星',125]];
let world, driving=false, ready=false, lost=false, walkYaw=-Math.PI/2, orbit=0, tilt=0, mission=0, message='', notice=0;
let last=0, epoch=0, challengeWait=0, resultShown=false, mapBg, shake=0, emit=0, audio, best=0, sliding=false;
let leaderboard=[];
try {
  best=Number(localStorage.getItem('bikini-drift-best'))||0;
  const saved=JSON.parse(localStorage.getItem('bikini-drift-leaderboard')||'[]');
  if(Array.isArray(saved))leaderboard=saved.filter(r=>Array.isArray(r)&&typeof r[0]==='string'&&Number.isFinite(r[1])).slice(0,5);
}catch{}
const {boat}=game;
let storage;try{storage=window.localStorage;}catch{}
const wallets=Object.fromEntries(Object.keys(roles).map(id=>[id,createWallet(storage,id)]));
let selected='c01',wallet=wallets.c01,subMode=false,subCameraLead=0;
const rolePicker=$('role-picker');
for(const [id,r] of Object.entries(roles)){const o=document.createElement('option');o.value=id;o.textContent=r.name;rolePicker.append(o);}
rolePicker.addEventListener('change',()=>selectRole(rolePicker.value));
let swimmer=null, swimEntry=null, autoRise=false, submersion=false, swimWake=0, film=0, facility=null, venuePending=false, venueEpoch=0;
const activeRun=()=>game.run&&!game.run.done;
const sceneTime=()=>Math.max(0,(last-epoch)/1000);
const walletUI=()=>{$('balance').textContent='¥'+wallet.read().balance;$('work-open').textContent=roles[selected].job;$('identity').textContent=roles[selected].name;};
walletUI();
const together=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const down=(...k)=>k.some(v=>keys.has(v));
const clampTown=(x,z)=>Math.abs(x)<155&&Math.abs(z)<175;
const floor=(x,z)=>world.floor(x,z);
const point=(x,z,y=.62)=>({x,z,y:floor(x,z)+y});
function unobstructed(x,z,y=.62){return clampTown(x,z)&&!world.collision.overlaps(point(x,z,y));}
function canDrive(x,z,yaw) {
  if(!clampTown(x,z))return false;
  const c=Math.cos(yaw),s=Math.sin(yaw),y=floor(x,z);
  for(const [u,v] of [[0,0],[-.51,-1.10],[.51,-1.10],[0,-1.37],[-.51,.93],[.51,.93]]) {
    const px=x+u*c-v*s,pz=z+u*s+v*c;
    if(Math.abs(floor(px,pz)-y)>.70 || world.collision.overlaps(point(px,pz,.53)))return false;
  }
  return true;
}
function announce(s,now=last) {message=s;notice=now+2300;}
function wakeAudio(){
  if(!audio){
    const Audio=window.AudioContext || window.webkitAudioContext;
    if(!Audio)return;
    try {
      const ctx=new Audio(), engine=ctx.createOscillator(), filter=ctx.createBiquadFilter(), volume=ctx.createGain();
      engine.type='triangle';filter.type='lowpass';filter.frequency.value=196;volume.gain.value=0;
      engine.connect(filter).connect(volume).connect(ctx.destination);engine.start();
      audio={ctx,engine,filter,volume};
    }catch{return;}
  }
  if(audio.ctx.state==='suspended')void audio.ctx.resume().catch(()=>{});
}
function reset(focus=true){
  ride=railEntry=null;
  game.railPosition=null;
  swimmer=swimEntry=null;subMode=false;game.sub=null;autoRise=false;player.bodyPitch=0;game.air=false;
  Object.assign(boat,startBoat());Object.assign(player,spawn,{walkTime:0,pace:0,baseY:undefined,height:roles[selected].height,hidden:false});
  driving=sliding=false;orbit=tilt=shake=0;walkYaw=-Math.PI/2;game.particles.length=0;game.run=null;
  resultShown=false;challengeWait=0;keys.clear();$('results').hidden=true;
  if(focus)canvas.focus({preventScroll:true});
  updateCamera(.1,true);
}
function setDriving(state){
  driving=state;orbit=tilt=0;
  if(!state){walkYaw=boat.yaw;player.yaw=Math.PI-boat.yaw;}
}
function interact(){
  if(!ready||menu.open||facility||venuePending||!$('results').hidden)return;
  if(ride){leaveRail();return;}
  if(subMode){leaveSub();return;}
  if(swimmer){if(swimmer.y-floor(swimmer.x,swimmer.z)<1.35)stopSwim();else announce('下潜到底可登岸，或点「自由模式」');return;}
  if(driving){
    if(game.run&&!game.run.done){announce('比赛进行中');return;}
    if(boat.speed>1.3){announce('停车后才能下车');return;}
    const c=Math.cos(boat.yaw),s=Math.sin(boat.yaw);
    const spots=[[boat.x+c*1.28,boat.z+s*1.28],[boat.x-c*1.28,boat.z-s*1.28],[boat.x-s*1.95,boat.z+c*1.95]];
    const spot=spots.find(([x,z])=>unobstructed(x,z));
    if(!spot){announce('这里太窄，换个地方停车');return;}
    [player.x,player.z]=spot;boat.vx=boat.vz=boat.speed=0;setDriving(false);return;
  }
  if(mission===1&&together(player,shop)<3.2){mission=2;announce('取餐成功 · 前往菠萝屋');return;}
  if(mission===2&&together(player,delivery)<3.0){mission=3;wallet.earn(12,'送餐工资');walletUI();announce('送餐完成 · +¥12');return;}
  const here=venues.find(v=>together(player,v)<2.9);
  if(here){if(here.id==='sub')toggleSub();else if(here.id==='restaurant')openJob(false);else if(here.id==='takoyaki'&&selected!=='c03')announce('切换到章鱼哥可开启摊位');else void openVenue(here.id);return;}
  if(together(player,boat)<2.65){setDriving(true);wakeAudio();}
}
function startChallenge(demo=false){
  if(!ready||facility)return;
  if(ride)leaveRail();
  if(subMode)leaveSub();
  if(swimmer)stopSwim();
  $('results').hidden=true;resultShown=false;keys.clear();wakeAudio();setDriving(true);
  const [x,z]=circuit[0], [nx,nz]=circuit[1];
  Object.assign(boat,startBoat(),{x,z,yaw:heading(nx-x,nz-z)});
  game.particles.length=0;game.run={...createRun(),demo};challengeWait=demo?1.5:3;updateCamera(.1,true);
  canvas.focus({preventScroll:true});
}
function finish(){
  const run=game.run;if(!run||resultShown)return;
  resultShown=true;keys.clear();
  const complete=run.index===gates.length, score=Math.round(run.score);
  if(!run.demo&&complete&&score>best){best=score;try{localStorage.setItem('bikini-drift-best',String(score));}catch{}}
  const rider=$('rider').value.trim()||'海绵宝宝';
  if(!run.demo&&complete && score>(leaderboard.find(r=>r[0]===rider)?.[1]??-1)){
    leaderboard=[...leaderboard.filter(r=>r[0]!==rider),[rider,score]].sort((a,b)=>b[1]-a[1]).slice(0,5);
    try{localStorage.setItem('bikini-drift-leaderboard',JSON.stringify(leaderboard));}catch{}
  }
  $('result-title').textContent=complete?(run.demo?'漂移示范完成':'漂移结算'):'挑战未完赛';
  $('result-detail').textContent=complete?'积分 '+score+' · 最长连漂 '+run.peak.toFixed(1)+' 秒 · 碰撞 '+run.penalties+' 次'+(run.demo?' · 示范不计排名':' · 本机最佳 '+best):
    '已通过 '+run.index+'/'+gates.length+' 道门 · 本轮 '+score+' 分（未完赛，不计排名）';
  const list=$('standings'); list.replaceChildren();
  const entries=[...rivals.map(([name,n])=>['基准 · '+name,n,false]),...leaderboard.map(([name,n])=>[name,n,complete&&!run.demo&&name===rider])].sort((a,b)=>b[1]-a[1]);
  for(const [[name,n,current],i] of entries.map((e,i)=>[e,i])) {
    const row=document.createElement('li'),label=document.createElement('span'),value=document.createElement('span');
    if(current)row.className='me';
    label.textContent=String(i+1).padStart(2,'0')+'　'+name;value.textContent=n+' PT';row.append(label,value);list.append(row);
  }
  $('results').hidden=false;$('again').focus({preventScroll:true});
}
function walk(dt){
  const forward=Number(down('KeyW','ArrowUp'))-Number(down('KeyS','ArrowDown'));
  const side=Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft'));
  const norm=Math.hypot(forward,side), yaw=walkYaw+orbit;
  if(norm>0){
    const speed=down('ShiftLeft','ShiftRight')?5.2:3.25;
    const dx=(forward*Math.sin(yaw)+side*Math.cos(yaw))/norm,dz=(-forward*Math.cos(yaw)+side*Math.sin(yaw))/norm;
    const x=player.x+dx*speed*dt,z=player.z+dz*speed*dt;
    const a=point(player.x,player.z), b=point(x,z);
    if(clampTown(x,z)&&Math.abs(b.y-a.y)<.26){
      const next=world.collision.slide(a,b);
      if(together(next,boat)>1.02 || together(next,boat)>together(player,boat)){
        const distance=together(next,player);
        player.x=next.x;player.z=next.z;player.pace=blend(player.pace,clamp(distance/dt*.30,0,1),12,dt);player.walkTime+=distance*.55;
      }else player.pace=blend(player.pace,0,13,dt);
    }else player.pace=blend(player.pace,0,13,dt);
    const aim=Math.PI-heading(dx,dz);player.yaw+=wrap(aim-player.yaw)*(1-Math.exp(-18*dt));
  }else player.pace=blend(player.pace,0,13,dt);
  player.height=roles[selected].height;player.baseY=undefined;player.hidden=false;
}
function drive(dt){
  const run=game.run;
  const old={x:boat.x,z:boat.z};
  const throttle=Number(down('KeyW','ArrowUp'))-Number(down('KeyS','ArrowDown'));
  const turn=Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft'));
  const waiting=challengeWait>0;
  if(waiting)challengeWait=Math.max(0,challengeWait-dt);
  const input=waiting?{throttle:0,turn:0,handbrake:false}:run?.demo&&!run.done?demoInput(boat,gates[run.index]):{throttle,turn,handbrake:down('Space'),nitro:down('ShiftLeft','ShiftRight','KeyN')};
  boat.refill=wallet.has('turbo')?13:7;boat.paint=wallet.has('paint');
  const result=stepBoat(boat,input,dt,world.roadDistance(boat.x,boat.z)<.09,canDrive);
  sliding=result.sliding;
  if(result.hit)shake=Math.max(shake,.12);
  if(run&&!waiting&&!run.done){updateRun(run,boat,old,result,dt);if(run.done)finish();}
  if(result.sliding||result.boosting){
    emit+=dt*(result.boosting?58:42);
    while(emit>=1){
      emit--;const side=Math.random()<.5?-.60:.60,s=Math.sin(boat.yaw),c=Math.cos(boat.yaw);
      game.particles.push({x:boat.x+c*side-s*.95,y:floor(boat.x,boat.z)+.13,z:boat.z+s*side+c*.95,
        vx:boat.vx*.22+(Math.random()-.5)*1.5,vz:boat.vz*.22+(Math.random()-.5)*1.5,
        age:0,life:.38+Math.random()*.45,size:.085+Math.random()*.13,boost:result.boosting});
    }
  }
  player.x=boat.x-Math.sin(boat.yaw)*.22;player.z=boat.z+Math.cos(boat.yaw)*.22;
  player.height=roles[selected].height*.91;player.yaw=Math.PI-boat.yaw;player.baseY=floor(boat.x,boat.z)+.43;player.pace=0;player.hidden=false;
}

function selectRole(id){
  if(!roles[id]||!ready||facility||venuePending||activeRun()){rolePicker.value=selected;return;}
  selected=id;wallet=wallets[id];player.id=id;player.height=roles[id].height;walletUI();if(!menu.open)canvas.focus();announce('正在操作 · '+roles[id].name);
}
function openJob(commute){
  if(ride)leaveRail();
  const kind=roles[selected].work;
  if(commute&&['takoyaki'].includes(kind)){openDestination(kind);return;}
  if(commute&&!activeRun()&&!subMode&&!swimmer&&!driving&&together(player,shop)>3.2){Object.assign(player,{x:shop.x,z:shop.z});updateCamera(.1,true);}
  void openVenue(kind,commute);
}
function openDestination(kind){
  if(ride)leaveRail();
  const v=venueById(kind);
  if(!v||!ready||activeRun()||subMode||swimmer||driving){announce('请先结束比赛或停车回到步行');return;}
  Object.assign(player,{x:v.x+.85,z:v.z+1.30,pace:0});updateCamera(.1,true);void openVenue(kind);
}
function toggleSub(){
  if(!ready||facility||venuePending)return;
  if(ride)leaveRail();
  if(subMode){leaveSub();return;}
  if(activeRun()){announce('先返回自由模式');return;}
  if(driving){if(boat.speed>1.3){announce('停车后才能驾驶潜艇');return;}interact();if(driving)return;}
  const at=swimmer??player,y=Math.min(world.surfaceY-1.4,Math.max(floor(at.x,at.z)+1.1,swimmer?.y??-1e4));
  if(!swimEntry)swimEntry={x:player.x,z:player.z,yaw:walkYaw};
  game.sub=makeSub(at.x,y,at.z,walkYaw+orbit);swimmer=null;autoRise=false;subMode=true;
  player.hidden=true;orbit=tilt=0;subCameraLead=0;wakeAudio();updateCamera(.1,true);canvas.focus();
}
function leaveSub(){
  if(!subMode)return;
  const {x,y,z,yaw}=game.sub;
  if(Math.abs(x)<155&&Math.abs(z)<175&&y-floor(x,z)<1.75&&unobstructed(x,z)){
    Object.assign(player,{x,z,baseY:undefined,bodyPitch:0,hidden:false});swimEntry=null;
  }else{
    swimmer=makeSwimmer(x,y,z);player.hidden=false;
  }
  walkYaw=yaw;subMode=false;orbit=tilt=0;updateCamera(.1,true);canvas.focus();
}
function driveSub(dt){
  const forward=Number(down('KeyW','ArrowUp'))-Number(down('KeyS','ArrowDown')),turn=Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft'));
  stepSub(game.sub,{forward,turn,vertical:Number(down('Space'))-Number(down('KeyC')),boost:down('ShiftLeft','ShiftRight','KeyN')},dt,sceneTime(),world.surfaceY,floor,(a,b,yaw)=>{
    const p=world.collision.slide(a,b),c=Math.cos(yaw),s=Math.sin(yaw);
    for(const i of [-1.35,1.35])if(world.collision.overlaps({x:p.x+s*i,y:p.y,z:p.z-c*i}))return {x:a.x,y:p.y,z:a.z};
    return p;
  });
  const s=game.sub;
  subCameraLead+=dt*16;
  if(subCameraLead>1){subCameraLead--;game.particles.push({x:s.x-Math.sin(s.yaw)*2.55,y:s.y,z:s.z+Math.cos(s.yaw)*2.55,vx:-s.vx*.23,vz:-s.vz*.23,age:0,life:1.0,size:.13});}
}
function updateSubCamera(dt,snap){
  const s=game.sub,yaw=s.yaw+orbit,k=snap?1000:6.1,range=7.3;
  const p=world.collision.slide(s,{x:s.x-Math.sin(yaw)*range,y:Math.min(world.surfaceY-.30,s.y+2.9+tilt),z:s.z+Math.cos(yaw)*range});
  camera.x=blend(camera.x,p.x,k,dt);camera.y=blend(camera.y,Math.max(p.y,floor(p.x,p.z)+.48),k,dt);camera.z=blend(camera.z,p.z,k,dt);
  camera.yaw+=wrap(yaw-camera.yaw)*(1-Math.exp(-k*dt));camera.pitch=blend(camera.pitch,-.29+tilt*.55+s.vy*.018,k,dt);
}
function toggleSwim(){
  if(!ready||facility||venuePending)return;
  if(ride)leaveRail();
  if(subMode){leaveSub();return;}
  if(swimmer){stopSwim();return;}
  if(activeRun()){announce('先切换到自由模式再下水');return;}
  if(driving){if(boat.speed>1.3){announce('停车下船后才能游泳');return;}interact();if(driving)return;}
  swimEntry={x:player.x,z:player.z,yaw:walkYaw};
  swimmer=makeSwimmer(player.x,world.floor(player.x,player.z)+.65,player.z);autoRise=false;swimWake=0;
  canvas.focus();$('swim-toggle').textContent='结束游泳';
}
function stopSwim(){
  if(!swimmer)return;
  const near=swimmer.y-floor(swimmer.x,swimmer.z)<1.6&&unobstructed(swimmer.x,swimmer.z);
  if(!near){Object.assign(player,swimEntry);walkYaw=swimEntry.yaw;announce('已返回入水点');}
  player.yaw=Math.PI-walkYaw;player.bodyPitch=0;player.baseY=undefined;swimmer=swimEntry=null;autoRise=false;game.air=false;orbit=tilt=0;
  updateCamera(.1,true);canvas.focus();
}
function swim(dt){
  const forward=Number(down('KeyW','ArrowUp'))-Number(down('KeyS','ArrowDown'));
  const side=Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft'));
  const vertical=down('KeyC')?-1:down('Space')?1:0;
  if(vertical<0)autoRise=false;
  const yaw=walkYaw+orbit, time=sceneTime();
  const surface=stepSwim(swimmer,{forward,side,vertical,yaw,sprint:down('ShiftLeft','ShiftRight'),ascend:autoRise,fins:wallet.has('fins')},dt,time,world.surfaceY,floor,(a,b)=>world.collision.slide(a,b));
  const speed=Math.hypot(swimmer.vx,swimmer.vz);
  if(surface)autoRise=false;
  const aim=Math.PI-(speed>.4?heading(swimmer.vx,swimmer.vz):yaw);
  player.yaw+=wrap(aim-player.yaw)*(1-Math.exp(-8*dt));player.height=roles[selected].height;
  player.bodyPitch=blend(player.bodyPitch,surface?.18:clamp(Math.atan2(Math.max(.3,speed),swimmer.vy+1.3),.28,2.18),5,dt);
  player.x=swimmer.x;player.z=swimmer.z;player.baseY=swimmer.y-(surface?roles[selected].height*.65:roles[selected].height*.27)+Math.sin(swimmer.stroke*3)*.055;
  player.pace=surface?.12:clamp((speed+Math.abs(swimmer.vy))*.14,.18,1);player.walkTime+=dt*(.38+player.pace);
  if(!surface){
    swimWake+=dt*(2+Math.abs(swimmer.vy)*1.6+speed*.6);
    while(swimWake>=1){swimWake--;game.particles.push({x:swimmer.x+(Math.random()-.5)*.55,y:swimmer.y+.07,z:swimmer.z+(Math.random()-.5)*.55,vx:-swimmer.vx*.14,vz:-swimmer.vz*.14,age:0,life:.65,size:.045+Math.random()*.08});}
  }
}
function swimCamera(dt,snap){
  const {x,y,z,stroke}=swimmer,yaw=walkYaw+orbit;
  const crest=world.surfaceY+swell(x,z,sceneTime()), surface=y>crest-.54;
  const range=surface?3.25:3.5;
  const tx=x-Math.sin(yaw)*range,tz=z+Math.cos(yaw)*range;
  let ty=surface?world.surfaceY+swell(tx,tz,sceneTime())+.86:y+.84+tilt*.62;
  if(!surface)ty=Math.min(ty,world.surfaceY+swell(tx,tz,sceneTime())-.09);
  const subject={x,y:y+.18,z};
  const safe=world.collision.slide(subject,{x:tx,y:Math.max(ty,floor(tx,tz)+.46),z:tz});
  const k=snap?1000:6;
  camera.x=blend(camera.x,safe.x,k,dt);camera.y=blend(camera.y,safe.y,k,dt);camera.z=blend(camera.z,safe.z,k,dt);
  camera.yaw+=wrap(yaw-camera.yaw)*(1-Math.exp(-k*dt));
  camera.pitch=blend(camera.pitch,(surface?-.09:-.14)+tilt*.81+Math.sin(stroke*2.3)*.017+(!surface?clamp(swimmer.vy*.025,-.30,.35):0),k,dt);
}
function freeMode(){
  if(facility||venuePending){closeVenue();return;}
  if(ride){leaveRail();return;}
  if(subMode)leaveSub();
  if(swimmer)stopSwim();
  if(activeRun()||!$('results').hidden){boat.vx=boat.vz=boat.speed=0;boat.boosting=false;}
  resultShown=false;game.run=null;challengeWait=0;$('results').hidden=true;keys.clear();canvas.focus();
}
async function openVenue(kind,commute=false){
  if(!ready||facility||venuePending)return;
  if(ride)leaveRail();
  if(activeRun()||swimmer||subMode){announce('请先返回地面自由模式');return;}
  if(driving&&boat.speed>1.3){announce('请先停车再进入');return;}
  if(driving){interact();if(driving)return;}
  if(kind==='work'&&commute&&together(player,shop)>3.2){
    Object.assign(player,{x:shop.x,z:shop.z,yaw:Math.PI*2,pace:0,baseY:undefined});walkYaw=Math.PI;orbit=tilt=0;updateCamera(.1,true);
  }
  const ticket=++venueEpoch;venuePending=true;keys.clear();
  $('venue').hidden=false;hud.inert=true;$('venue').setAttribute('aria-busy','true');$('venue-title').textContent=kind==='work'?'蟹堡王 / 后厨':kind==='store'?'街区商店':'活动加载中';
  $('venue-status').textContent='正在准备场景…';$('work-ui').hidden=true;$('store-ui').hidden=true;
  $('venue-exit').focus();
  try{
    const params={wallet,selected,models:window.bikiniMeshes,onBalance:walletUI,active:()=>ticket===venueEpoch};
    const normal=['work','store'].includes(kind);
    const opened=normal?await (await import('./business.js')).openBusiness(kind,params):await (await import('./activities.js')).openActivity(kind,params);
    if(ticket!==venueEpoch){opened?.close();return;}
    facility=opened;
    $('venue').removeAttribute('aria-busy');
  }catch(error){if(ticket===venueEpoch){console.error(error);$('venue-status').textContent='此场景加载失败，可退出后重试。';}}
  finally{if(ticket===venueEpoch){venuePending=false;$('venue').removeAttribute('aria-busy');}}
}
function closeVenue(){
  ++venueEpoch;venuePending=false;facility?.close();facility=null;hud.inert=false;$('venue').hidden=true;$('venue').removeAttribute('aria-busy');
  $('work-ui').hidden=true;$('store-ui').hidden=true;keys.clear();walletUI();canvas.focus();
}
function toggleRail(){
  if(!ready||facility||venuePending)return;
  if(ride){leaveRail();return;}
  if(activeRun()){announce('先结束漂移挑战，再乘坐小火车');return;}
  if(!game.rail){
    try{game.rail=buildRail(floor,p=>world.collision.overlaps(p));}
    catch(error){console.error(error);announce('观光环线暂时无法通行');return;}
  }
  if(subMode)leaveSub();
  if(swimmer)stopSwim();
  if(driving){if(boat.speed>1.3){announce('请先停车，再乘坐小火车');return;}interact();if(driving)return;}
  railEntry={x:player.x,z:player.z,yaw:walkYaw};
  ride=boardRail(game.rail,player);game.railPosition=ride;
  keys.clear();notice=0;orbit=tilt=0;moveRail(0);updateCamera(.1,true);
}
function leaveRail(){
  const car=railPose(game.rail,ride.s-carSpacing),c=Math.cos(car.yaw),s=Math.sin(car.yaw);
  let exit;
  for(const d of [2,2.8,3.6,4.4]){
    for(const side of [1,-1]){
      const x=car.x+c*d*side,z=car.z+s*d*side;
      if(!unobstructed(x,z)||together({x,z},boat)<1.6||Math.abs(floor(x,z)-floor(car.x,car.z))>.9)continue;
      if(world.collision.clearLine(point(car.x,car.z),point(x,z))){exit={x,z,yaw:car.yaw};break;}
    }
    if(exit)break;
  }
  exit??=railEntry;ride=railEntry=game.railPosition=null;
  walkYaw=exit.yaw;orbit=tilt=0;
  Object.assign(player,{x:exit.x,z:exit.z,yaw:Math.PI-walkYaw,baseY:undefined,pace:0,hidden:false});
  keys.clear();announce('已下车 · 自由探索');updateCamera(.1,true);canvas.focus({preventScroll:true});
}
function moveRail(dt){
  if(dt)stepRail(game.rail,ride,dt);
  const car=railPose(game.rail,ride.s-carSpacing);
  const dx=Math.sin(car.yaw),dz=-Math.cos(car.yaw);
  Object.assign(player,{x:car.x+dx*.15,z:car.z+dz*.15,yaw:Math.PI-car.yaw,baseY:floor(car.x,car.z)+.72,pace:0,hidden:false});
}
function updateCamera(dt,snap=false){
  if(subMode){updateSubCamera(dt,snap);return;}
  if(swimmer){swimCamera(dt,snap);return;}
  const target=driving?boat:player, yaw=(ride?Math.PI-player.yaw-.54:driving?boat.yaw:walkYaw)+orbit;
  const ground=floor(target.x,target.z), range=ride?7.5:driving?5.4+boat.speed*.09:3.8, elevation=(ride?4.45:driving?3.00:2.18)+tilt*3;
  const p={x:target.x,y:ground+(ride?1.65:driving?1.05:1.10),z:target.z};
  let x=p.x-Math.sin(yaw)*range,z=p.z+Math.cos(yaw)*range,y=ground+elevation;
  for(let n=0;n<7&&!world.collision.clearLine(p,{x,y,z});n++){
    x=p.x+(x-p.x)*.78;z=p.z+(z-p.z)*.78;y+=.15;
  }
  y=Math.max(y,floor(x,z)+.50);
  const k=snap?1000:ride?4.9:driving?7.7:11;
  camera.x=blend(camera.x,x,k,dt);camera.y=blend(camera.y,y,k,dt);camera.z=blend(camera.z,z,k,dt);
  if(world.collision.overlaps(camera)){camera.x=x;camera.y=y;camera.z=z;}
  const look=heading(p.x-camera.x,p.z-camera.z);
  camera.yaw+=wrap(look-camera.yaw)*(1-Math.exp(-k*dt));
  const pitch=Math.atan2(p.y-camera.y,Math.hypot(p.x-camera.x,p.z-camera.z))+(driving?.085:.09);
  camera.pitch=blend(camera.pitch,pitch+Math.sin(last*.068)*shake*.20,k,dt);
}
const mapScale=4.25;
const px=x=>(x+61)*mapScale+12, pz=z=>(z+83)*mapScale+18;
const labels=new Map(venues.map(v=>{const el=document.createElement('span');el.className='venue-label';el.style.color=v.color;el.textContent=v.name;$('world-labels').append(el);return [v.id,el];}));
function makeMap(){
  mapBg=document.createElement('canvas');mapBg.width=map.width;mapBg.height=map.height;
  const g=mapBg.getContext('2d');g.lineJoin=g.lineCap='round';g.fillStyle='#0c2932';g.fillRect(0,0,map.width,map.height);
  g.strokeStyle='#234b51';g.lineWidth=1;
  for(let i=22;i<map.width;i+=42){g.beginPath();g.moveTo(i,0);g.lineTo(i,map.height);g.stroke();}
  for(let i=16;i<map.height;i+=42){g.beginPath();g.moveTo(0,i);g.lineTo(map.width,i);g.stroke();}
  for(const lane of world.lanes){
    if(lane.length<2)continue;g.beginPath();g.moveTo(px(lane[0].x),pz(lane[0].z));
    for(const p of lane)g.lineTo(px(p.x),pz(p.z));
    g.lineWidth=Math.max(3,lane[0].width*mapScale*1.3);g.strokeStyle='#698d8dad';g.stroke();
  }
  g.strokeStyle='#eafa67ae';g.lineWidth=3;g.setLineDash([4,5]);g.beginPath();
  circuit.forEach(([x,z],i)=>i?g.lineTo(px(x),pz(z)):g.moveTo(px(x),pz(z)));g.stroke();g.setLineDash([]);
  for(const m of destinations){
    const x=px(m.x),z=pz(m.z);g.fillStyle=m.color;g.beginPath();g.arc(x,z,4.2,0,7);g.fill();
    g.font='bold 18px system-ui';g.strokeStyle='#102730';g.lineWidth=4;
    const tx=m.name==='菠萝屋'?x-54:m.name==='泡芙驾校'?x-14:x+8, tz=m.name==='菠萝屋'?z-16:m.name==='泡芙驾校'?z+21:z+5;
    g.strokeText(m.name,tx,tz);g.fillText(m.name,tx,tz);
  }
}
function updateMap(target){
  const g=mapCtx;g.drawImage(mapBg,0,0);
  if(ride){
    g.strokeStyle='#7ff8e8';g.lineWidth=3;g.beginPath();
    game.rail.samples.forEach(({x,z},i)=>i?g.lineTo(px(x),pz(z)):g.moveTo(px(x),pz(z)));g.stroke();
    for(const stop of game.rail.stations){g.beginPath();g.arc(px(stop.x),pz(stop.z),5,0,7);g.fillStyle='#17383b';g.fill();g.stroke();}
  }
  const mark=(p,r,color)=>{g.beginPath();g.arc(px(p.x),pz(p.z),r,0,7);g.strokeStyle=color;g.lineWidth=3;g.stroke();};
  if(!driving)mark(boat,6,'#ffac82');
  const gate=gates[game.run?.index];if(gate&&!game.run.done)mark(gate,11,'#eafa67');
  if(!gate&&mission>0&&mission<3)mark(mission===1?shop:delivery,10,'#ffb48d');
  if(target){mark(target,14,'#102730');mark(target,11,'#edff82');}
  const p=subMode?game.sub:driving?boat:player;
  const outside=px(p.x)<0||px(p.x)>map.width||pz(p.z)<0||pz(p.z)>map.height;
  $('map-location').textContent=(ride?'观光环线 · ':outside?'近海 · ':'')+Math.round(p.x)+' / '+Math.round(p.z);
  g.save();g.translate(clamp(px(p.x),10,map.width-10),clamp(pz(p.z),10,map.height-10));
  g.rotate(subMode?game.sub.yaw:driving?boat.yaw:Math.PI-player.yaw);g.fillStyle='#eaffff';g.strokeStyle='#082730';g.lineWidth=3;
  g.beginPath();g.moveTo(0,-12);g.lineTo(8,8);g.lineTo(0,4);g.lineTo(-8,8);g.closePath();g.stroke();g.fill();g.restore();
}
function drawLabels(target){
  const aspect=canvas.clientWidth/Math.max(canvas.clientHeight,1), cos=Math.cos(camera.yaw),sin=Math.sin(camera.yaw),p=Math.sin(camera.pitch),q=Math.cos(camera.pitch);
  for(const v of venues){
    const el=labels.get(v.id),x=v.x-camera.x,z=v.z-camera.z,y=floor(v.x,v.z)+2.0-camera.y,along=x*sin-z*cos;
    const depth=along*q+y*p,h=(x*cos+z*sin)*(aspect<1?1.25:1.55)/aspect/depth,i=(y*q-along*p)*1.48/depth;
    el.hidden=!!facility||(target&&target.id!==v.id)||depth<1||depth>35||Math.abs(h)>.88||Math.abs(i)>.68;
    if(!el.hidden){el.style.left=(50+50*h)+'%';el.style.top=(50-50*i)+'%';el.style.opacity=String(Math.max(.36,1-depth/48));}
  }
}
function updateWaypoint(now){
  const target=waypoint&&!ride&&!activeRun()&&!(mission===1||mission===2)?waypoint:null;
  if(!target){waypointHUD.hidden=true;return null;}
  const position=subMode?game.sub:swimmer??(driving?boat:player);
  const reading=waypointReading(position,target,camera.yaw,(subMode||swimmer)?floor(target.x,target.z)+1:undefined);
  if(reading.arrived){
    waypoint=null;waypointHUD.hidden=true;announce('已到达 · '+target.name,now);return null;
  }
  const text=reading.direction+' · '+reading.distance+' m';
  if($('waypoint-name').textContent!==target.name)$('waypoint-name').textContent=target.name;
  if($('waypoint-reading').textContent!==text)$('waypoint-reading').textContent=text;
  waypointHUD.hidden=false;
  return target;
}
function showHUD(now){
  const run=game.run;
  const kmh=ride?Math.round(ride.speed*3.6):driving?Math.round(boat.speed*3.6):Math.round(player.pace*11);
  $('gauge-value').textContent=subMode?Math.max(0,world.surfaceY-game.sub.y).toFixed(1):swimmer?Math.max(0,world.surfaceY-swimmer.y).toFixed(1):String(kmh).padStart(2,'0');
  $('sub-toggle').textContent=subMode?'离开潜艇':'驾驶潜艇';
  $('gauge-unit').textContent=swimmer||subMode?' m 深':' km/h';
  $('speedbar').style.width=(swimmer?clamp(swimmer.y/world.surfaceY*100,0,100):clamp(kmh/(boat.boosting?88:49)*100,0,100))+'%';
  $('nitro-meter').hidden=!driving;$('nitro-bar').style.width=boat.nitro+'%';
  $('swim-toggle').textContent=swimmer?'结束游泳':'自由游泳';
  $('surface-toggle').hidden=!swimmer;$('surface-toggle').textContent=autoRise?'停止上浮':'浮向海面';
  $('vehicle-gauge').hidden=!driving&&!swimmer&&!subMode&&!ride;
  $('walk-keys').hidden=driving||!!swimmer||subMode||!!ride;
  $('game-keys').hidden=!driving;$('swim-keys').hidden=!swimmer;$('sub-keys').hidden=!subMode;
  $('rail-keys').hidden=!ride;hud.classList.toggle('on-rail',!!ride);
  $('touch-space').hidden=!driving&&!swimmer&&!subMode;
  $('touch-space').textContent=swimmer||subMode?'上浮':'手刹';$('touch-nitro').hidden=!driving;$('touch-dive').hidden=!swimmer&&!subMode;
  $('movement').textContent=ride?(ride.wait?'站台停靠':'自动巡航'):subMode?'潜艇航行':swimmer?(game.air?'海面漂浮':'自由游泳'):driving?(boat.boosting?'氮气加速':sliding?'漂移中':'船车驾驶中'):'步行中';
  $('run-stats').hidden=!run||run.done;
  if(ride){
    const stop=game.rail.stations[ride.station];
    const length=game.rail.length,percent=Math.floor(((ride.s-game.rail.stations[0].s+length)%length)/length*100);
    $('mode').textContent='海底小火车 / 观光环线';
    $('objective-title').textContent=(ride.wait?'停靠 · ':'下一站 · ')+stop.name;
    $('objective-text').textContent='环线 '+percent+'% · 拖动看风景，按 E 随时下车。';
  }else if(subMode){
    $('mode').textContent='自由探索 / 潜艇';$('objective-title').textContent='自由航行';
    $('objective-text').textContent='W/S 航行，A/D 转向，空格上浮、C 下潜，Shift 推进。B / E 离艇。';
  }else if(swimmer){
    $('mode').textContent='自由探索 / 游泳';$('objective-title').textContent=game.air?'浮出海面':autoRise?'正在上浮':'在海中自由游泳';
    $('objective-text').textContent=game.air?'浪会托着你起伏。按 C 潜回水下。':'空格上浮，C 下潜，Shift 加速；也可点「浮向海面」。';
  }else if(run&&!run.done){
    $('mode').textContent=run.demo?'泡芙驾校 / 观摩示范':'泡芙驾校 / 漂移杯';$('objective-title').textContent='检查门 '+run.index+' / '+gates.length;
    $('objective-text').textContent=run.demo?'观察入弯时机。随时点「漂移挑战」自己驾驶。':'依次穿过发光门。提速后按住空格入弯，反打修正。';
    $('score').textContent=Math.round(run.score);$('timer').textContent=(65-run.elapsed).toFixed(1)+' s';
  }else{
    $('mode').textContent=mission>0&&mission<3?'蟹堡王 / 送餐':'自由探索';
    $('objective-title').textContent=mission===1?'去蟹堡王取餐':mission===2?'送回菠萝屋':mission===3?'蟹堡已送达':'从菠萝屋出发';
    $('objective-text').textContent=mission===1?'沿主街向西，到地图橙圈旁，下车按 E 取餐。':mission===2?'返回菠萝屋的橙圈旁，下车按 E 交付。':
      mission===3?'你可以继续逛街、重新送餐，或者挑战本机漂移榜。':driving?'沿主街自由驾驶，或去泡芙驾校试试漂移。':'走近船车按 E 上车，或者沿街探索。';
  }
  const task=mission===1&&together(player,shop)<3.2?'取餐':mission===2&&together(player,delivery)<3?'交付':null;
  const nearVenue=venues.find(v=>together(player,v)<2.9);
  const prompt=ride||subMode?null:swimmer?(swimmer.y-floor(swimmer.x,swimmer.z)<1.35?'走上沙床':null):driving?(boat.speed<1.3&&!run?'下车':null):task||(nearVenue?'进入 '+nearVenue.name:together(player,boat)<2.65?'上船车':null);
  $('prompt').hidden=!prompt;$('prompt').textContent=prompt?'【 E 】 '+prompt:'';
  const target=updateWaypoint(now);
  const pop=challengeWait>0?String(Math.ceil(challengeWait)):now<notice?message:run&&!run.done&&run.chain>.2?'漂移 ×'+(1+Math.min(2,run.chain*.52)).toFixed(1):'';
  $('pop').hidden=!pop;$('pop').textContent=pop;
  updateMap(target);drawLabels(target);
}
function frame(now){
  if(lost||!diveControls)return;
  const dt=clamp((now-last)/1000,0,.065);last=now;
  if(menu.open||!$('venue').hidden){if(audio)audio.volume.gain.setTargetAtTime(0,audio.ctx.currentTime,.12);requestAnimationFrame(frame);return;}
  if($('results').hidden){
    if(ride)moveRail(dt);
    else for(let rem=dt;rem>1e-6;){const sub=Math.min(rem,1/120);if(subMode)driveSub(sub);else if(swimmer)swim(sub);else if(driving)drive(sub);else walk(sub);rem-=sub;}
  }
  shake*=Math.exp(-dt*8);
  for(const p of game.particles){p.age+=dt;p.y+=dt*.9;p.x+=p.vx*dt;p.z+=p.vz*dt;}
  game.particles=game.particles.filter(p=>p.age<p.life);
  updateCamera(dt);
  if(audio){const {ctx,engine,filter,volume}=audio,t=ctx.currentTime;engine.frequency.setTargetAtTime(43+boat.speed*11,t,.09);filter.frequency.setTargetAtTime(140+boat.speed*26,t,.1);volume.gain.setTargetAtTime(driving&&!document.hidden&&$('results').hidden?.027+boat.speed*.0022:0,t,.12);}
  game.air=!!swimmer&&camera.y>world.surfaceY+swell(camera.x,camera.z,sceneTime());
  if(game.air!==submersion){film=1;submersion=game.air;}
  film=Math.max(0,film-dt*1.45);$('water-film').style.opacity=String(film*.63);$('view').classList.toggle('boost',boat.boosting&&driving);
  boat.paint=wallet.has('paint');game.residents=residents(sceneTime(),selected);
  player.waterline=game.air?world.surfaceY+swell(player.x,player.z,sceneTime())-.035:undefined;
  world.render(camera,sceneTime(),now/1000,{vertical:boat.boosting&&driving?74:68},game);
  showHUD(now);requestAnimationFrame(frame);
}
const codes=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight','Space','KeyE','KeyR','KeyQ','KeyN','KeyV','KeyC','KeyG','KeyB','Escape']);
window.addEventListener('keydown',e=>{
  if(!ready||!diveControls||menu.open||!codes.has(e.code)||e.target===rolePicker)return;
  if(!$('venue').hidden){if(e.code==='Escape'){e.preventDefault();closeVenue();}return;}
  if(!$('results').hidden){if(e.code==='Escape')freeMode();return;}
  if(e.code==='Space'&&e.target instanceof HTMLButtonElement)return;
  e.preventDefault();keys.add(e.code);
  if(e.repeat)return;
  if(e.code==='KeyE')interact();if(e.code==='KeyR')reset();if(e.code==='KeyQ')orbit=tilt=0;
  if(e.code==='KeyV')toggleSwim();if(e.code==='KeyB')toggleSub();if(e.code==='KeyG'&&swimmer)autoRise=!autoRise;if(e.code==='Escape')freeMode();
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>keys.clear());
document.addEventListener('visibilitychange',()=>keys.clear());
let pointer=null;
canvas.addEventListener('pointerdown',e=>{canvas.focus();canvas.setPointerCapture(e.pointerId);pointer=[e.pointerId,e.clientX,e.clientY];});
canvas.addEventListener('pointermove',e=>{
  if(pointer?.[0]!==e.pointerId)return;
  orbit=wrap(orbit+(e.clientX-pointer[1])*.008);tilt=clamp(tilt+(e.clientY-pointer[2])*.004,-.23,.6);pointer=[e.pointerId,e.clientX,e.clientY];
});
for(const name of ['lostpointercapture','pointerup','pointercancel'])canvas.addEventListener(name,()=>pointer=null);
for(const button of document.querySelectorAll('[data-key]')){
  button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);keys.add(button.dataset.key);if(button.dataset.key==='KeyE')interact();});
  for(const name of ['lostpointercapture','pointerup','pointercancel'])button.addEventListener(name,()=>keys.delete(button.dataset.key));
}
menuOpen.addEventListener('click',()=>{
  if(!ready||facility||venuePending||!$('results').hidden)return;
  keys.clear();pointer=null;
  $('rail-action').textContent=ride?'下车 · 返回自由探索':'乘坐海底小火车';
  $('rail-description').textContent=ride?'可在沿途安全位置下车':'环线巡游 · 自动停靠 10 站';
  rolePicker.disabled=!!activeRun();
  waypointPicker.value=waypoint?.id??'';waypointClear.hidden=!waypoint;
  menu.showModal();menuOpen.setAttribute('aria-expanded','true');
});
function closeMenu(focus){
  menu.close();menuOpen.setAttribute('aria-expanded','false');keys.clear();focus.focus({preventScroll:true});
}
menu.addEventListener('cancel',e=>{e.preventDefault();closeMenu(menuOpen);});
menu.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMenu(menuOpen);}
});
menu.addEventListener('click',e=>{
  if(e.target===menu||e.target.closest('#mode-close')){closeMenu(menuOpen);return;}
  const category=e.target.closest('[data-category]');
  if(category){selectMenuCategory(category.dataset.category);return;}
  if(e.target.closest('#waypoint-form'))return;
  if(e.target.closest('.menu-body button'))closeMenu(canvas);
},true);
$('waypoint-form').addEventListener('submit',e=>{
  e.preventDefault();
  const target=destinations.find(point=>point.id===waypointPicker.value);
  if(!target)return;
  waypoint=target;closeMenu(canvas);
  if(ride||activeRun()||mission===1||mission===2)announce('已设定地标 · 当前活动结束后显示导航');
});
waypointClear.addEventListener('click',()=>{waypoint=null;closeMenu(canvas);announce('已取消导航');});
$('rail-toggle').addEventListener('click',toggleRail);
$('event').addEventListener('click',()=>startChallenge());$('again').addEventListener('click',()=>startChallenge());
$('demo').addEventListener('click',()=>startChallenge(true));
$('free').addEventListener('click',freeMode);$('free-mode').addEventListener('click',freeMode);
$('swim-toggle').addEventListener('click',toggleSwim);
$('surface-toggle').addEventListener('click',()=>{if(swimmer){autoRise=!autoRise;canvas.focus();}});
$('work-open').addEventListener('click',()=>openJob(true));
$('sub-toggle').addEventListener('click',toggleSub);
$('camp-open').addEventListener('click',()=>openDestination('camp'));
$('festival-open').addEventListener('click',()=>openDestination('festival'));
$('shop-open').addEventListener('click',()=>void openVenue('store'));
$('venue-exit').addEventListener('click',closeVenue);
$('mission').addEventListener('click',()=>{if(game.run&&!game.run.done)return;mission=1;canvas.focus();});
function fail(error){ready=false;lost=true;if(menu.open)menu.close();hud.hidden=true;$('loading').hidden=false;$('loading-text').textContent=error;$('retry').hidden=false;}
$('return-to-sea').addEventListener('click',e=>{
  if(!embeddedDive)return;
  e.preventDefault();closeMenu(canvas);notifySurface('bikini-dive-return');
});
window.addEventListener('message',e=>{
  if(!embeddedDive||e.source!==window.parent||e.origin!==location.origin||e.data?.boot!==diveBoot||!ready)return;
  if(e.data.type==='bikini-dive-enter')notifySurface('bikini-dive-presented');
  if(e.data.type==='bikini-dive-controls'&&!diveControls){
    diveControls=true;epoch=last=performance.now();canvas.focus({preventScroll:true});requestAnimationFrame(frame);
  }
  if(e.data.type==='bikini-dive-leave'){
    diveControls=false;keys.clear();audio?.ctx.suspend();
  }
});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('图形连接中断，请重新加载。');audio?.ctx.suspend();});
window.addEventListener('DOMContentLoaded',async()=>{
  try {
    window.bikiniDriving={prepareRoads,reserve,grade,createRenderer,surfaceShader};
    const sharedModels=embeddedDive?window.parent.getShallowModelPayload?.():undefined;
    window.bikiniMeshes=await decodeModels(await (sharedModels??prefetchModels()));
    await import('../underwater/bikini-layout.js');await import('../underwater/world.js');
    world=window.createDiveWorld(canvas);
    makeMap();reset(false);await world.openingArt;
    ready=true;epoch=last=performance.now();
    world.render(camera,0,last/1000,{vertical:68},game);
    hud.hidden=false;$('loading').hidden=true;showHUD(last);
    if(diveControls){canvas.focus({preventScroll:true});requestAnimationFrame(frame);}
    else{
      notifySurface('bikini-dive-ready');
      if(diveQuery.get('enter')==='1')notifySurface('bikini-dive-presented');
    }
  }catch(error){console.error(error);fail('街区未能加载，请使用支持 WebGL 2 的浏览器重试。');notifySurface('bikini-dive-error');}
});
