import * as T from '../surface/vendor/three.module.js';
import {character} from './kitchen-scene.js';
import {roles} from './district.js';
import {covers,spots,tables} from './activity-rules.js';
let renderer;const avatars=new Map();
const colors={wood:0x875333,steel:0x7b9d9d,blue:0x328f9c,rust:0xcf563a,cream:0xf6e5ba,gold:0xf5bc60,ink:0x1c3439,green:0x65904b};
export function buildScene(canvas,kind,models,selected){
  renderer??=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.1));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(44,1,.15,60);
  const concert=kind==='festival', camp=kind==='camp', cook=kind==='takoyaki'||camp, interior=!concert&&!cook;
  const bg=concert?0x160f36:camp?0x142b3c:kind==='takoyaki'?0x254d58:0x21464b;
  scene.background=new T.Color(bg);scene.fog=new T.Fog(bg,14,36);
  const mats={};
  const material=c=>mats[c]??=(new T.MeshStandardMaterial({color:c,roughness:.74}));
  function mesh(g,c,x,y,z,parent=scene){const o=new T.Mesh(g,typeof c==='number'?material(c):c);o.position.set(x,y,z);parent.add(o);return o;}
  const box=(w,h,d,c,x,y,z,p)=>mesh(new T.BoxGeometry(w,h,d),c,x,y,z,p);
  const cyl=(a,b,h,c,x,y,z,p,n=20)=>mesh(new T.CylinderGeometry(a,b,h,n),c,x,y,z,p);
  const sphere=(r,c,x,y,z,p)=>mesh(new T.SphereGeometry(r,12,9),c,x,y,z,p);
  const group=(x,y,z,p=scene)=>{const o=new T.Group();o.position.set(x,y,z);p.add(o);return o;};
  const glow=(c)=>new T.MeshBasicMaterial({color:c});
  const stageNoise=Array.from({length:4},(_,i)=>new T.Color([0xcf60ff,0x5fcbff,0xff658c,0x8a8eff][i]));
  scene.add(new T.HemisphereLight(concert?0x8aa9ec:0xd9f6f6,concert?0x513173:0x947657,concert?2.0:2.5));
  const key=new T.DirectionalLight(camp?0xffb987:concert?0xe8abff:0xffedc5,2.75);key.position.set(-3,6,3);scene.add(key);
  const actors=new Map();
  function actor(id){
    if(actors.has(id))return actors.get(id);
    if(!avatars.has(id))avatars.set(id,character(models[id],roles[id].height));
    const a=avatars.get(id).clone();scene.add(a);actors.set(id,a);return a;
  }
  function pose(id,x,z,yaw=0,bob=0,y=0){const a=actor(id);a.position.set(x,y+bob,z);a.rotation.y=yaw;a.rotation.z=0;return a;}
  function sign(text,sub,x,y,z,w){
    const c=document.createElement('canvas');c.width=768;c.height=220;const g=c.getContext('2d');
    g.fillStyle=concert?'#24134e':'#193f42';g.fillRect(0,0,768,220);g.strokeStyle=concert?'#d675ff':'#e4ae5f';g.lineWidth=10;g.strokeRect(12,12,744,196);
    g.fillStyle='#f7eacd';g.textAlign='center';g.font='bold 61px Georgia';g.fillText(text,384,105);g.font='bold 27px sans-serif';g.fillText(sub,384,161);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    mesh(new T.PlaneGeometry(w,w*220/768),new T.MeshBasicMaterial({map:tex}),x,y,z);
  }
  const lit=[], seats=[], wells=[], smoke=[], fish=[], beams=[];let target, tray, observer;
  if(interior){
    box(14,.15,10,colors.blue,0,-.11,0);
    for(let x=-6.5;x<7;x+=.65)box(.017,.009,10,0x9dc4bb,x,-.026,0);
    for(let z=-4.7;z<5;z+=.64)box(14,.009,.017,0x9dc4bb,0,-.025,z);
    box(14,2.8,.20,0x679f94,0,1.37,-5);box(.22,2.35,10,0x427981,-7,1.17,0);
    for(const x of [-5,-2.5,0,2.5,5])box(.19,2.7,.22,colors.wood,x,1.5,-4.85);
    sign('THE KRUSTY KRAB','DINING ROOM  /  SERVICE',0,2.55,-4.84,4.1);
    for(const r of covers){box(r.w,1.14,r.d,colors.wood,r.x,.57,r.z);box(r.w+.12,.09,r.d+.06,colors.rust,r.x,1.13,r.z);}
    for(const [i,name] of tables.entries()){
      const {x,z}=spots[name];cyl(.67,.67,.12,colors.cream,x,.74,z);cyl(.11,.21,.72,colors.wood,x,.35,z);for(const side of [-1,1])box(.43,.45,.45,colors.rust,x+side*.79,.22,z);
      cyl(.22,.2,.04,colors.steel,x,.825,z);seats.push({x,z,i});
    }
    box(4.2,.86,.52,colors.wood,-2.8,.43,-4.39);box(4.35,.095,.65,colors.steel,-2.8,.88,-4.39);
    box(.88,.85,.56,colors.steel,4.62,.42,-4.62);box(.53,.49,.026,colors.ink,4.62,.49,-4.33);sphere(.067,colors.gold,4.77,.48,-4.31);
    box(1.10,.80,.50,colors.wood,4.67,.39,-2.57);box(.94,.04,.49,colors.steel,4.67,.80,-2.57);
    box(.13,1.8,1.01,colors.wood,-6.69,.9,4.1);
    target=mesh(new T.TorusGeometry(.44,.034,9,36),glow(0xecff84),0,.036,0);target.rotation.x=-Math.PI/2;
    if(kind==='stealth'){
      observer=new T.Mesh(new T.CircleGeometry(4.35,28,-.835,1.67),new T.MeshBasicMaterial({color:0xff7752,transparent:true,opacity:.17,side:T.DoubleSide,depthWrite:false}));
      observer.rotation.x=-Math.PI/2;scene.add(observer);
    }
    tray=group(0,0,0);cyl(.24,.24,.024,colors.steel,0,0,0,tray);cyl(.145,.16,.09,colors.gold,0,.067,0,tray);cyl(.14,.14,.032,0x683726,0,.038,0,tray);
  }else if(cook){
    box(30,.16,27,camp?0xae8866:0x58828a,0,-.10,-4);
    sign(camp?'CORAL CAMP':'SQUIDWARD\'S STALL',camp?'FIRE  /  GRILL  /  FRIENDS':'TAKOYAKI  /  MADE TO ORDER',0,2.9,-4.38,4.4);
    if(camp){
      for(const x of [-3.7,3.7]){
        const tent=mesh(new T.ConeGeometry(1.55,2.35,4),material(x<0?0xb15747:0x2f758b),x,1.075,-4.35);tent.rotation.y=Math.PI*.25;
        const door=mesh(new T.ConeGeometry(.68,1.02,3),material(0x302834),x,.48,-3.33);door.rotation.y=Math.PI;
      }
      for(let i=0;i<13;i++){
        const x=-6.1+i*.95,z=-2.9,y=2.40+.12*Math.cos(i*.49);sphere(.075,glow(i%2?0xffbe6d:0xff794b),x,y,z);if(i%6===0)box(.055,2.64,.055,colors.wood,x,1.32,z);
      }
      for(const x of [-3.8,3.8])box(2.2,.35,.52,colors.wood,x,.32,-.7);
    }else{
      for(const x of [-3.4,3.4])box(.13,3.4,.13,colors.wood,x,1.60,-1.30);
      for(let i=0;i<13;i++){
        const o=box(.53,.11,1.65,i%2?colors.rust:colors.cream,-3.18+i*.53,3.10,-1.2);o.rotation.x=-.24;
      }
    }
    box(4.7,.83,1.98,colors.wood,0,.43,.5);box(4.8,.11,2.03,colors.steel,0,.88,.5);
    box(3.72,.16,1.45,colors.ink,0,1,.55);
    for(let i=0;i<(camp?4:6);i++){
      const x=camp?(i-1.5)*.80:(i%3-1)*.9,z=camp?.53:(i<3?.12:.92);
      const pan=cyl(.30,.24,.057,0x284144,x,1.105,z);pan.userData.action=i;
      const r=mesh(new T.TorusGeometry(.294,.031,8,26),material(0x8da6a0),x,1.117,z);r.rotation.x=Math.PI/2;
      const food=group(x,1.155,z);const cooked=new T.MeshStandardMaterial({color:0xe0a253,roughness:.63});
      if(camp){box(.53,.022,.022,colors.cream,0,0,0,food);for(const j of [-.17,-.035,.10])box(.12,.12,.12,cooked,j,.045,0,food);}
      else{sphere(.22,cooked,0,.07,0,food);for(let j=0;j<5;j++)box(.022,.015,.05,0x78943e,Math.sin(j*4)*.15,.22,Math.cos(j*4)*.14,food);}
      wells.push({food,cooked,x,z,pan});
    }
    for(let i=0;i<12;i++){
      const m=new T.MeshBasicMaterial({color:camp?0xffbe7d:0xe8efe4,transparent:true,opacity:.1,depthWrite:false});smoke.push(sphere(1,m,0,0,0));
    }
    box(.77,.10,.65,colors.cream,-2.10,1.035,.45);
    if(camp){let i=0;for(const id of Object.keys(roles).filter(k=>k!==selected)){pose(id,-2.7+1.82*i,-1.7,(i-1.5)*-.12);i++;}}
    else{pose('c02',2.7,-1.0,-.22);pose('c01',3.7,-2.4,-.36);}
    pose(selected,0,-.96,0);
    if(camp)for(const a of actors.values()){
      const skewer=group(.25,.94,.24,a);box(.39,.019,.018,colors.cream,0,0,0,skewer);
      for(let j=0;j<3;j++)box(.08,.075,.06,0xb26f33,(j-1)*.09,0,0,skewer);
      skewer.visible=false;a.userData.skewer=skewer;
    }
  }else{
    box(17,.17,14,0x1f214c,0,-.10,1);
    box(9,.70,4.5,0x3c287b,0,.35,-2.7);box(9.16,.13,4.62,0x7a3aad,0,.76,-2.7);
    for(let i=-8;i<=8;i++)box(.37,.075,.07,glow(i%2?0xef89fb:0x7befff),i*.50,.72,-.35);
    sign('BUBBLE FEST','BIKINI BOTTOM LIVE',0,4.81,-5.07,5.1);
    for(const x of [-4.65,4.65]){
      box(.18,5.0,.18,colors.steel,x,2.53,-4.9);box(.58,.94,.44,0x1e1835,x*.87,1.02,-.8);
      for(let j=0;j<4;j++)box(.30,.21,.30,glow(0x9e67ff),x,1.1+j*.72,-4.71);
    }
    box(9.5,.14,.16,colors.steel,0,5.63,-4.87);
    const microphone=group(0,0,-1.05);cyl(.018,.018,1.23,colors.steel,0,1.38,0,microphone);sphere(.067,colors.ink,0,2.035,0,microphone);
    pose(selected,0,-1.74,0,0,.83);
    let i=0;for(const id of Object.keys(roles).filter(k=>k!==selected)){pose(id,-3.0+i*2,2.25,Math.PI);i++;}
    for(let row=0;row<5;row++)for(let col=0;col<10;col++){
      const x=(col-4.5)*1.10+.23*(row%2),z=.88+row*.84;
      const o=group(x,.4,z),c=stageNoise[(row*3+col)%4];
      const body=sphere(.24,[0x9969ab,0x688dad,0x78629b,0x965e81,0x917564][(row+col)%5],0,.23,0,o);body.scale.set(.89,1.36,.59);
      const tail=mesh(new T.ConeGeometry(.13,.24,3),material(0x776caa),0,.06,.13,o);tail.rotation.x=-1.1;
      const stick=cyl(.024,.024,.50,glow(c),.25,.45,0,o,8);fish.push({o,stick,row,col});
    }
    for(let i=0;i<5;i++){
      const beam=new T.Mesh(new T.ConeGeometry(1,1,20,1,true),new T.MeshBasicMaterial({color:stageNoise[i%4],transparent:true,opacity:.16,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}));scene.add(beam);beams.push(beam);
      const spot=new T.SpotLight(stageNoise[i%4],155,14,.35,.7,1.4);spot.position.set(-4+i*2,5.37,-4.27);scene.add(spot,spot.target);lit.push(spot);
    }
  }
  const ray=new T.Raycaster(),mouse=new T.Vector2();
  let size='';
  function render(state,t){
    const w=canvas.clientWidth||1,h=canvas.clientHeight||1,aspect=w/h;if(size!==w+'x'+h){size=w+'x'+h;renderer.setSize(w,h,false);cam.aspect=aspect;cam.updateProjectionMatrix();}
    const narrow=aspect<1;
    if(interior){
      for(const a of state.actors){const a0=pose(a.id,a.x,a.z,a.yaw,a.moving?Math.sin(t*13)*.035:0);a0.rotation.z=a.moving?Math.sin(t*8)*.06:0;}
      if(observer&&state.guard){observer.position.set(state.guard.x,.047,state.guard.z);observer.rotation.z=Math.atan2(-state.guard.fz,state.guard.fx);}
      if(state.pin){target.visible=true;target.position.set(state.pin.x,.107,state.pin.z);target.scale.setScalar(1+.16*Math.sin(t*6));}
      else target.visible=false;
      tray.visible=state.carry;const p=state.actors[0];tray.position.set(p.x+Math.sin(p.yaw)*.38,.96,p.z+Math.cos(p.yaw)*.39);
      cam.position.set(narrow?0:5.9,narrow?15:10.8,narrow?12:12.2);cam.lookAt(0,0,-.7);
    }else if(cook){
      wells.forEach(({food,cooked},i)=>{
        const c=state.wells[i];food.visible=c.stage!=='empty';food.rotation.y=c.stage==='turned'?.7:0;cooked.color.set(c.stage==='burnt'?0x30221b:c.stage==='done'?0xb36c32:c.stage==='turned'?0xd29649:0xe6bd83);
        food.position.y=c.stage==='done'?1.18:1.135+.015*Math.sin(t*15+i);
      });
      const live=wells.filter((_,i)=>['raw','turned'].includes(state.wells[i].stage));
      smoke.forEach((s,i)=>{s.visible=!!live.length;const a=live[i%live.length];if(a){const v=(t*.42+i*.093)%1;s.position.set(a.x+Math.sin(v*6+i)*.11,v*.86+1.3,a.z+Math.cos(v*7+i)*.12);s.scale.setScalar(.035+v*.09);s.material.opacity=(1-v)*.19;}});
      for(const [i,[,a]] of [...actors].entries()){a.position.y=.024*Math.sin(t*3+i);if(a.userData.skewer){a.userData.skewer.visible=state.eating;a.userData.skewer.position.y=.93+Math.max(0,Math.sin(t*5+i))*.28;}a.rotation.z=.056*Math.sin(t*2+i)*(camp?2:1)+(state.eating?.09*Math.sin(t*16+i):0);}
      cam.position.set(narrow?.2:3.1,narrow?6.4:4.7,narrow?11:7.2);cam.lookAt(0,1.17,-1.27);
    }else{
      const clock=state.beat??t, beat=clock*108/60, a=actor(selected);
      a.position.y=.83+.18*Math.pow(Math.max(0,Math.sin(beat*Math.PI)),2);a.rotation.z=Math.sin(beat*Math.PI)*.18;a.rotation.y=Math.sin(beat*Math.PI*.5)*.26;
      for(const f of fish){f.o.position.y=.37+.14*Math.max(0,Math.sin(beat*Math.PI+f.col*.43+f.row*.61));f.stick.rotation.z=Math.sin(beat*Math.PI+f.col*.51)*.89;}
      beams.forEach((b,i)=>{
        const light=lit[i],end=new T.Vector3(Math.sin(clock*.91+i)*4.8,.78,-1.3+Math.sin(clock*.62+i*.55)*2.2);
        light.target.position.copy(end);const d=light.position.clone().sub(end);b.position.copy(end).lerp(light.position,.5);b.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());b.scale.set(1.35,d.length(),1.35);b.material.opacity=.12+.055*Math.sin(beat*Math.PI+i);
      });
      cam.position.set(narrow?0:2.1,narrow?5.7:4.4,narrow?12:9.9);cam.lookAt(0,1.73,-2.05);
    }
    renderer.render(scene,cam);
  }
  function hit(e){const r=canvas.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(mouse,cam);return ray.intersectObjects(wells.map(w=>w.pan))[0]?.object.userData.action;}
  function destroy(){scene.traverse(o=>{if(!o.isMesh)return;const cached=[...avatars.values()].some(a=>{let hit=false;a.traverse(p=>{if(p.geometry===o.geometry)hit=true;});return hit;});if(!cached){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}});}
  return {render,hit,destroy};
}
