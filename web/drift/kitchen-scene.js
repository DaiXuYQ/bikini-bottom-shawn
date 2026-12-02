import * as T from '../surface/vendor/three.module.js';
const V=(x,y,z)=>new T.Vector3(x,y,z);
const materials=(color,roughness=.5,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const clamp=T.MathUtils.clamp;
function bytes(base64){return Uint8Array.from(atob(base64),c=>c.charCodeAt(0));}
export function character(src,height){
  const p=new Uint16Array(bytes(src.p).buffer),c=bytes(src.c),n=bytes(src.n),uv=src.t?new Uint16Array(bytes(src.t).buffer):null;
  const geometry=new T.BufferGeometry(), xyz=new Float32Array(p.length), rgb=new Float32Array(p.length), normal=new Float32Array(p.length), col=new T.Color();
  for(let i=0;i<p.length;i+=3){
    col.setRGB(c[i]/255,c[i+1]/255,c[i+2]/255,T.SRGBColorSpace);
    rgb.set([col.r,col.g,col.b],i);
    for(let j=0;j<3;j++){xyz[i+j]=src.min[j]+p[i+j]/65535*src.extent[j];normal[i+j]=Math.max(-1,(n[i+j]<128?n[i+j]:n[i+j]-256)/127);}
  }
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3));geometry.setAttribute('normal',new T.BufferAttribute(normal,3));geometry.setAttribute('color',new T.BufferAttribute(rgb,3));
  if(uv)geometry.setAttribute('uv',new T.BufferAttribute(Float32Array.from(uv,x=>x/65535),2));
  const raw=bytes(src.i).buffer;geometry.setIndex(new T.BufferAttribute(src.wide?new Uint32Array(raw):new Uint16Array(raw),1));
  if(src.opaqueCount)geometry.setDrawRange(0,src.opaqueCount);
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.71,side:T.DoubleSide});
  if(uv&&src.tex){new T.TextureLoader().load(src.tex,map=>{map.colorSpace=T.SRGBColorSpace;map.flipY=true;material.map=map;material.vertexColors=!!src.texMultiply;material.needsUpdate=true;});}
  const group=new T.Group(), mesh=new T.Mesh(geometry,material);mesh.castShadow=true;
  mesh.position.y=-src.min[1];group.add(mesh);group.scale.setScalar(height/src.extent[1]);return group;
}
function seeded(seed=17){return()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;}
function texture(base,grain,kind){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const c=canvas.getContext('2d'), r=seeded(381);
  c.fillStyle=base;c.fillRect(0,0,256,256);
  for(let i=0;i<4100;i++){const x=r()*256,y=r()*256,d=r()*(kind==='wood'?16:4);c.fillStyle=i%2?grain:'#241309';c.globalAlpha=r()*.20;c.fillRect(x,y,kind==='wood'?d*4:d,kind==='wood'?1:d*.65);}
  c.globalAlpha=1;
  if(kind==='tile'){c.strokeStyle='#28413f';c.lineWidth=7;c.strokeRect(0,0,256,256);c.strokeStyle='#f0e5c9';c.lineWidth=2;c.strokeRect(6,6,244,244);}
  const result=new T.CanvasTexture(canvas);result.colorSpace=T.SRGBColorSpace;result.wrapS=result.wrapT=T.RepeatWrapping;return result;
}
const sizes={bottom:.15,patty:.15,lettuce:.068,cheese:.046,tomato:.11,top:.28};
export function createKitchen(canvas,models){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.21;
  const scene=new T.Scene();scene.background=new T.Color(0x15353e);scene.fog=new T.Fog(0x15353e,11,28);
  const camera=new T.PerspectiveCamera(40,1,.05,45), mouse=new T.Vector2(),ray=new T.Raycaster();
  const pickables=[];const picks=(o,id)=>{o.userData.action=id;pickables.push(o);return o;};
  const steel=materials(0xa2adad,.31,.69), black=materials(0x252c2b,.72,.30), copper=materials(0xb9582f,.40,.45), enamel=materials(0x326266,.40,.22);
  const wood=new T.MeshStandardMaterial({map:texture('#9c6744','#e2ad78','wood'),roughness:.74});
  const green=materials(0x5fb3a5,.61), trim=materials(0x693f2d,.68), white=materials(0xf3e5c9,.29), rust=materials(0xa44427,.55);
  function mesh(g,m,x,y,z,root=scene){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;root.add(o);return o;}
  const box=(w,h,d,m,x,y,z,g)=>mesh(new T.BoxGeometry(w,h,d),m,x,y,z,g);
  const cyl=(a,b,h,m,x,y,z,g,n=32)=>mesh(new T.CylinderGeometry(a,b,h,n),m,x,y,z,g);
  const ball=(r,m,x,y,z,g)=>mesh(new T.SphereGeometry(r,18,12),m,x,y,z,g);
  function plank(w,h,d,x,y,z){return box(w,h,d,wood,x,y,z);}
  scene.add(new T.HemisphereLight(0xd7f6ff,0x9b765a,2.05));
  const sun=new T.SpotLight(0xffdcaa,100,16,Math.PI*.28,.4,1.45);sun.position.set(-1.8,5.4,3.9);sun.target.position.set(0,1.1,0);scene.add(sun,sun.target);sun.castShadow=true;
  sun.shadow.mapSize.set(768,768);sun.shadow.normalBias=.023;sun.shadow.bias=-.00019;
  const edge=new T.PointLight(0x69dcf6,48,10,1.7);edge.position.set(3.9,2.5,-1.5);scene.add(edge);
  const tile=texture('#49666a','#8aaca6','tile');tile.repeat.set(18,14);
  const floor=box(15,.14,13,new T.MeshStandardMaterial({map:tile,roughness:.78}),0,-.11,-1.7);floor.castShadow=false;
  box(14,4.2,.18,green,0,2.1,-4.85);box(.20,4.2,11,enamel,-6,2.1,-.05);
  for(let i=-8;i<=8;i++) plank(.32,3.0,.09,i*.70,1.41,-4.70);
  for(const h of [.18,1.30,3.26])box(14,.17,.17,trim,0,h,-4.58);
  const portMat=new T.MeshStandardMaterial({color:0x197794,roughness:.32,emissive:0x164754,emissiveIntensity:.56});
  for(const x of [-3.60,3.58]){
    const bezel=cyl(.78,.78,.13,copper,x,2.5,-4.54);bezel.rotation.x=Math.PI/2;
    const pane=cyl(.68,.68,.135,portMat,x,2.5,-4.46);pane.rotation.x=Math.PI/2;
    for(let j=0;j<12;j++){const a=j*Math.PI/6;ball(.030,steel,x+.728*Math.cos(a),2.5+.728*Math.sin(a),-4.38);}
    box(1.18,.032,.035,steel,x,2.5,-4.35);
  }
  const sign=document.createElement('canvas');sign.width=880;sign.height=230;const sg=sign.getContext('2d');
  sg.fillStyle='#202f2d';sg.fillRect(0,0,880,230);sg.strokeStyle='#d9a65c';sg.lineWidth=8;sg.strokeRect(13,13,854,204);sg.textAlign='center';sg.fillStyle='#ffedbb';sg.font='italic bold 78px Georgia';sg.fillText('THE KRUSTY KRAB',440,111);sg.font='bold 25px sans-serif';sg.fillStyle='#f3b461';sg.fillText('GALLEY  •  EST. BIKINI BOTTOM',440,173);
  const signTex=new T.CanvasTexture(sign);signTex.colorSpace=T.SRGBColorSpace;
  mesh(new T.PlaneGeometry(3.06,.80),new T.MeshBasicMaterial({map:signTex}),0,2.83,-4.63);
  // Two prep surfaces and the steel grill share a single counter.
  plank(7.65,.84,1.58,0,.43,.45);box(7.72,.14,1.65,trim,0,.89,.45);box(7.60,.085,1.61,wood,0,.997,.45);
  for(let i=-5;i<=5;i++)plank(.32,.62,.04,i*.62,.47,1.25);
  plank(5.0,.11,.53,0,1.31,-3.73);plank(4.2,.09,.45,0,2.04,-4.31);
  for(let i=0;i<12;i++){
    const x=-1.87+i*.34,h=.13+(i%3)*.06;
    cyl(.107,.102,h,i%3===0?white:i%3===1?enamel:copper,x,2.085+h/2,-4.28);
    cyl(.111,.109,.045,black,x,2.104+h,-4.28);
  }
  for(const x of [-2.2,0,2.2]){
    cyl(.014,.014,1.55,black,x,3.80,-.75);cyl(.26,.49,.31,rust,x,3.04,-.75);
    cyl(.405,.405,.04,new T.MeshBasicMaterial({color:0xffdfaa}),x,2.88,-.75);
  }
  const grillX=-1.82, prepX=.12;
  box(1.54,.19,1.14,steel,grillX,1.13,.31);
  const plateMetal=box(1.38,.053,.99,black,grillX,1.25,.30);picks(plateMetal,'flip');
  for(let i=0;i<10;i++)box(1.31,.022,.018,steel,grillX,1.286,-.12+i*.094);
  for(const x of [-2.31,-1.85,-1.39]){const knob=cyl(.061,.061,.05,black,x,1.14,.90);knob.rotation.x=Math.PI/2;}
  const board=box(1.21,.032,1.14,wood,prepX,1.063,.44);board.material=materials(0xb98858,.67);
  const plate=new T.Group();plate.position.set(prepX,1.10,.43);scene.add(plate);
  cyl(.43,.35,.043,white,0,0,0,plate);
  const rim=mesh(new T.TorusGeometry(.397,.026,10,48),white,0,.028,0,plate);rim.rotation.x=Math.PI/2;
  const foodM={bottom:materials(0xc6893a,.78),top:materials(0xcf882e,.62),patty:materials(0x75422d,.85),lettuce:materials(0x46972c,.65),tomato:materials(0xd64124,.44),cheese:materials(0xf6b735,.58)};
  for(const [k,m] of Object.entries(foodM)){m.map=texture('#eee2ca',k==='patty'?'#483325':'#8f775b','food');m.bumpMap=m.map;m.bumpScale=k==='patty'?.03:.012;}
  const seeds=materials(0xf4d694,.69), char=materials(0x251912,.91), rawM=materials(0xa14c42,.73);
  function food(id,root,y=0){
    const g=new T.Group();root.add(g);g.position.y=y;
    if(id==='top'){
      const a=mesh(new T.SphereGeometry(.30,42,16,0,Math.PI*2,0,Math.PI/2),foodM.top,0,.02,0,g);a.scale.y=.83;
      cyl(.297,.287,.046,foodM.top,0,.023,0,g);
      const random=seeded(24);
      for(let i=0;i<29;i++){
        const a=random()*Math.PI*2,r=Math.sqrt(random())*.255;
        const m=ball(.011,seeds,r*Math.cos(a),.023+.249*Math.sqrt(1-(r/.3)**2),r*Math.sin(a),g);m.scale.set(1.65,.49,.55);m.rotation.y=a;
      }
    } else if(id==='lettuce'){
      const pts=[], ix=[], segments=56;
      for(const f of [0,1])for(let i=0;i<segments;i++){
        const a=i*Math.PI*2/segments,r=f*(.30+.036*Math.sin(a*11)+.018*Math.sin(a*17));
        pts.push(r*Math.cos(a),.038+f*.019*Math.sin(a*13),r*Math.sin(a));
      }
      for(let i=0;i<segments;i++)ix.push(i,segments+i,segments+(i+1)%segments);
      const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pts,3));geom.setIndex(ix);geom.computeVertexNormals();
      const green=foodM.lettuce.clone();green.side=T.DoubleSide;green.map=green.bumpMap=null;mesh(geom,green,0,0,0,g);
    } else if(id==='cheese') {
      const o=box(.48,.043,.48,foodM.cheese,0,.024,0,g);o.rotation.y=.51;
    } else if(id==='tomato'){
      for(const x of [-.126,.126])cyl(.17,.17,.075,foodM.tomato,x,.046,x*.32,g,40);
    } else {
      const radius=id==='patty'?.285:.298;
      const o=cyl(radius,radius*.92,id==='patty'?.121:.143,foodM[id],0,id==='patty'?.064:.071,0,g,56);
      if(id==='patty')for(let i=0;i<6;i++)box(.40-i%2*.045,.006,.012,char,0,.126,(i-2.5)*.065,g);
      o.castShadow=true;
    }
    return g;
  }
  const raw=food('patty',scene);raw.position.set(grillX+.12,1.29,.32);raw.children[0].material=rawM;raw.visible=false;picks(raw,'flip');
  const trayIds=['bottom','lettuce','cheese','tomato','top','raw'];
  trayIds.forEach((id,i)=>{
    const x=i===5?-3.23:1.14+(i%3)*.68,z=i===5?.43:i<3?.68:.03;
    const tray=new T.Group();tray.position.set(x,1.055,z);scene.add(tray);
    box(.63,.06,.53,steel,0,0,0,tray);box(.58,.036,.48,black,0,.042,0,tray);
    const f=food(id==='raw'?'patty':id,tray,.072);f.scale.setScalar(.77);if(id==='raw')f.children[0].material=rawM;
    picks(tray,id);
  });
  const bell=new T.Group();bell.position.set(3.44,1.06,.79);scene.add(bell);cyl(.152,.168,.034,black,0,.017,0,bell);ball(.136,copper,0,.076,0,bell).scale.y=.60;cyl(.026,.026,.064,steel,0,.16,0,bell);picks(bell,'serve');
  const spatula=new T.Group();scene.add(spatula);box(.17,.028,.26,steel,0,0,-.16,spatula);box(.045,.042,.42,wood,0,.03,.17,spatula);
  const steam=new T.Group();scene.add(steam);steam.position.set(grillX+.1,1.36,.30);
  for(let i=0;i<20;i++){
    const m=new T.MeshBasicMaterial({color:0xe8f9ee,transparent:true,opacity:.1,depthWrite:false});
    ball(1,m,0,0,0,steam).castShadow=false;
  }
  const cook=character(models.c01,1.69);scene.add(cook);cook.position.set(-.81,0,-.76);
  const guests=new Map();let guest;
  const play={action:'',t:-10,flip:false,serving:false};
  let controls, state;
  const stack=new T.Group();plate.add(stack);
  function setOrder(order){
    state=order;play.serving=false;play.t=-10;play.action='';renderer.shadowMap.needsUpdate=true;plate.position.set(prepX,1.10,.43);plate.rotation.set(0,0,0);
    if(guest)guest.visible=false;
    const key=order.recipe.model;
    if(!guests.has(key)){const g=character(models[key],1.62);scene.add(g);guests.set(key,g);}
    guest=guests.get(key);guest.visible=true;guest.position.set(2.65,0,-1.96);guest.rotation.y=-.28;
    for(const o of [...stack.children])stack.remove(o);
  }
  function animate(action,now){
    play.action=action;play.t=now;renderer.shadowMap.needsUpdate=true;
    if(action==='serve')play.serving=true;
    if(action==='discard'||action==='raw'){
      if(action==='discard')while(stack.children.length>state.stack.length)stack.remove(stack.children.at(-1));
      return;
    }
    if(action==='flip')return;
    if(play.serving)return;
    const y=.051+state.stack.slice(0,-1).reduce((a,k)=>a+sizes[k],0);
    const item=food(action,stack,y);item.userData.land=y;item.userData.started=now;
  }
  function render(now){
    let w=Math.max(2,canvas.clientWidth),h=Math.max(2,canvas.clientHeight);
    if(w!==controls?.w||h!==controls?.h){controls={w,h};renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    const narrow=w/h<1.02;
    const dt=(now-play.t)*.001, move=Math.sin(Math.PI*clamp(dt/.63,0,1));
    const glancing=play.action==='flip'||play.action==='raw'?-1.63:play.action==='serve'?1.0:0;
    cook.position.x=-.81+.43*move*Math.sign(glancing);cook.position.y=.013*Math.sin(now*.0034);cook.rotation.set(.015+.17*move,-.30+.34*move*Math.sign(glancing),-.07*move);
    if(guest){guest.position.y=.018*Math.sin(now*.0035);guest.rotation.z=.037*Math.sin(now*.0029);}
    raw.visible=state.grill;steam.visible=state.grill;
    if(raw.visible){
      const heat=state.heated[state.side];rawM.color.set(heat>=10?0x30241b:heat>=2.5?0x7a4530:0xae5649);
      raw.rotation.x=play.action==='flip'?Math.PI*(state.side?clamp(dt/.40,0,1):1+clamp(dt/.40,0,1)):state.side*Math.PI;
      raw.position.y=1.30+(play.action==='flip'?.26*Math.sin(Math.PI*clamp(dt/.4,0,1)):0);
      for(let i=0;i<steam.children.length;i++){
        const p=steam.children[i], t=(now*.0008+i*.085)%1;
        p.position.set(Math.sin(i*8+t*5)*(.10+t*.20),t*.83,Math.cos(i*7+t*4)*(.14+t*.16));
        p.scale.setScalar(.025+.095*t);p.material.opacity=(1-t)*.26;
      }
    }
    spatula.position.set(grillX-.63+move*.63,1.32+move*.23,.46-move*.20);spatula.rotation.set(-move*.7,0,move*.42);
    for(const item of stack.children)if(item.userData.started){const progress=clamp((now-item.userData.started)/410,0,1);item.position.y=item.userData.land+.78*(1-progress)**2;}
    if(play.serving){const a=clamp(dt/.87,0,1);plate.position.set(T.MathUtils.lerp(prepX,2.59,a),1.10+.30*Math.sin(Math.PI*a*.9),T.MathUtils.lerp(.43,-1.19,a));}
    camera.position.set(narrow?.12:.67,narrow?4.55:3.78,narrow?8.3:6.45);camera.lookAt(0,1.34,-.75);
    renderer.render(scene,camera);
  }
  function hit(e){const r=canvas.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);
    const found=ray.intersectObjects(pickables,true).find(({object})=>{let p=object;while(p&&p.visible){if(p.userData.action)return true;p=p.parent;}return false;});
    let v=found?.object;while(v&&!v.userData.action)v=v.parent;return v?.userData.action;
  }
  return {setOrder,animate,render,hit};
}
