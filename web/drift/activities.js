import {roles} from './district.js';
import {clamp} from './driving.js';
import {spots,tables,covers,distance,clearPath,patrol,visible,makeService,serviceInteract,makeGrill,grillTick,grillClick,beatInterval,createChart,rhythmHit} from './activity-rules.js';
const $=id=>document.getElementById(id);
const titles={service:'蟹堡王 / 上菜班',manager:'蟹堡王 / 店长值班',stealth:'蟹堡王 / 秘方行动',takoyaki:'章鱼哥小摊 / 章鱼小丸子',camp:'珊瑚湾 / 烧烤露营',festival:'泡泡音乐节 / 主舞台'};
const names={pass:'传菜口',table1:'一号桌',table2:'二号桌',table3:'三号桌',safe:'秘方保险箱',exit:'后门',sink:'洗碗台',cook:'海绵宝宝 · 后厨',serve:'派大星 · 传菜'};
const key2lane={ArrowLeft:0,ArrowDown:1,ArrowUp:2,ArrowRight:3,KeyA:0,KeyS:1,KeyW:2,KeyD:3};
const notes=['←','↓','↑','→'];
const initial={service:{x:-5.5,z:3.7},manager:{x:-4.85,z:-2.72},stealth:{x:-5.5,z:3.8}};
let sceneImport;
function audioMusic(ctx){
  const root=[48,48,53,55,45,45,53,55];
  const tone=(time,hz,amplitude,len,type='sine',slide=1)=>{
    const o=ctx.createOscillator(),a=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,time);o.frequency.exponentialRampToValueAtTime(Math.max(27,hz*slide),time+len);
    a.gain.setValueAtTime(.0001,time);a.gain.exponentialRampToValueAtTime(amplitude,time+.012);a.gain.exponentialRampToValueAtTime(.0001,time+len);
    o.connect(a).connect(ctx.destination);o.start(time);o.stop(time+len+.02);
  };
  let i=0;const start=ctx.currentTime+.24;
  function schedule(){const next=ctx.currentTime+.72;while(start+i*beatInterval/2<next&&i<83){
    const a=start+i*beatInterval/2, b=root[Math.floor(i/4)%root.length],f=m=>440*2**((m-69)/12);
    if(i%2===0){tone(a,110,.26,.19,'sine',.28);tone(a,f(b),.09,.32,'triangle');}
    else tone(a,1280+(i%3)*240,.017,.08,'triangle',.64);
    if(i%8===4||i%8===6)tone(a,490,.045,.09,'sine',.39);
    tone(a,f(b+[12,7,19,15,12,19,22,15][i%8]),i%2?.04:.07,.21,'triangle');i++;
  }}
  schedule();const id=setInterval(schedule,100);
  return {time:()=>ctx.currentTime-start,close(){clearInterval(id);}};
}
export async function openActivity(kind,{wallet,selected,models,onBalance,active}){
  if(!titles[kind])throw Error('Unknown activity '+kind);
  sceneImport??=import('./activity-scene.js');const {buildScene}=await sceneImport;if(!active())return null;
  const stage=$('activity-canvas'),ui=$('activity-ui'),buttons=$('activity-actions'),rhythm=$('rhythm');
  stage.hidden=false;ui.hidden=false;$('venue-status').textContent='';$('venue-title').textContent=titles[kind];
  let view;
  try{view=buildScene(stage,kind,models,selected);}catch(e){stage.hidden=true;ui.hidden=true;throw e;}
  const interior=!!initial[kind],grilling=kind==='camp'||kind==='takoyaki',concert=kind==='festival';
  const avatar={id:selected,...initial[kind],yaw:0,moving:false};
  let session='detect', attention=0, inspected=new Set(), lift=false, outcome='', score=0, runT=0, combo=0, bestCombo=0;
  let order=makeService(), wells=makeGrill(kind==='camp'?4:6), eatUntil=0, boxCount=0, target=null, raf=0, prev=performance.now(), elapsed=0;
  let chart=createChart(), running=false, music, audio, clockStart=0, paid=false, feedbackAt=-1, drivingKey=new Set();
  const liveButtons=new Map(), lanes=[];buttons.replaceChildren();rhythm.replaceChildren();rhythm.hidden=!concert;
  function say(text){$('activity-hint').textContent=text;}
  function title(a,b){$('activity-title').textContent=a;$('activity-detail').textContent=b;}
  function reward(n,label){wallet.earn(n,label);onBalance();return ' · +¥'+n;}
  function makeBtn(id,text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',fn);buttons.append(b);liveButtons.set(id,b);return b;}
  function focusless(){if(document.activeElement instanceof HTMLElement)document.activeElement.blur();}
  function resetInterior(next=session){session=next;Object.assign(avatar,initial[kind]);target=null;attention=0;runT=0;outcome='';inspected=new Set();lift=false;order=makeService();refresh();}
  function currentStop(){return kind==='service'&&!order.done?(order.stage==='pickup'?'pass':order.stage==='deliver'?order.orders[order.index]:'sink'):
    kind==='stealth'?(lift?'exit':'safe'):kind==='manager'&&session==='audit'?(!inspected.has('cook')?'cook':'serve'):null;}
  function navTo(dest){
    if(!dest)return;
    const nodes=[avatar,...covers.flatMap(r=>[-1,1].flatMap(a=>[-1,1].map(b=>({x:r.x+a*(r.w/2+.34),z:r.z+b*(r.d/2+.34)})))),dest];
    const n=nodes.length,cost=Array(n).fill(Infinity),from=Array(n).fill(-1),rest=new Set(nodes.map((_,i)=>i));cost[0]=0;
    while(rest.size){let i=[...rest].sort((a,b)=>cost[a]-cost[b])[0];rest.delete(i);if(i===n-1)break;
      if(!Number.isFinite(cost[i]))break;
      for(const j of rest)if(clearPath(nodes[i],nodes[j],.19)&&cost[i]+distance(nodes[i],nodes[j])<cost[j]){cost[j]=cost[i]+distance(nodes[i],nodes[j]);from[j]=i;}}
    let path=[];for(let i=n-1;i>0&&from[i]>=0;i=from[i])path.unshift(nodes[i]);
    if(path.length)target=path;else say('路线被挡住，请先绕开。');
  }
  const act=()=>{
    if(outcome)return;
    target=null;
    if(kind==='service'){
      const text=serviceInteract(order,avatar);if(order.done)outcome=text+reward(24,'派大星 · 服务员工资');say(outcome||text);return;
    }
    if(kind==='stealth'){
      const pin=spots[lift?'exit':'safe'];if(distance(avatar,pin)>1.25){say('先走到 '+names[lift?'exit':'safe']);return;}
      if(!lift){lift=true;say('拿到了秘方，躲开蟹老板，从后门离开。');}
      else{outcome='已带着秘方撤离'+reward(42,'痞老板 · 秘方行动');say(outcome);}return;
    }
    if(session==='detect'){
      const target=patrol('spy',runT);if(distance(avatar,target)>1.44||!clearPath(avatar,target)){say('要靠近痞老板，别让柜台挡在中间。');return;}
      outcome='已抓到痞老板'+reward(30,'蟹老板 · 巡查工资');say(outcome);
    }else{
      const check=currentStop();if(!check)return;
      if(distance(avatar,spots[check])>1.25){say('请到 '+names[check]+' 检查。');return;}
      const task=patrol(check==='cook'?'chef':'waiter',runT);
      if(!task.moving){say(check==='serve'?'派大星暂时停在工位，等他开始送餐再检查。':'海绵宝宝正在等下一单，等他开始备餐再检查。');return;}
      inspected.add(check);
      if(inspected.size===2){outcome='两项工作检查完成'+reward(20,'蟹老板 · 监督工资');say(outcome);}
      else say('后厨出餐正常，请去传菜口检查派大星。');
    }
  };
  function refresh(){
    if(interior){
      const stop=currentStop();
      if(kind==='service')title('已完成 '+order.index+' / 3 桌',outcome||'下一站：'+names[stop]+'。WASD 移动，E 互动。');
      if(kind==='manager')title(session==='detect'?'巡查：抓出痞老板':'监督：海绵宝宝和派大星',outcome||(session==='detect'?'观察青绿色小身影的路线，靠近后按 E。':'已检查 '+inspected.size+' / 2 · 下一站 '+names[stop]));
      if(kind==='stealth')title(lift?'撤离：带秘方到后门':'潜入：打开保险箱',outcome||'警觉 '+Math.round(attention*100)+'% · 用柜台遮挡蟹老板的视线。');
      liveButtons.get('route').hidden=!stop||!!outcome||kind==='stealth';
      liveButtons.get('interact').disabled=!!outcome;
    }
    if(grilling){
      const count=wells.filter(w=>w.stage==='done').length;
      title(kind==='camp'?'营火晚餐 · '+count+' / 4':'章鱼小丸子 · '+count+' / 6',kind==='camp'?'所有角色都来营地了。烤熟四串，开餐后大家一起吃。':'倒面糊、翻面、装盒。凑满六颗交给顾客。');
      wells.forEach((w,i)=>{const b=liveButtons.get('well'+i);const stamp={empty:'下料',raw:w.a>=1.7?'可翻面':'煎第一面',turned:w.b>=1.7?'可装盘':'煎第二面',done:'完成',burnt:'已焦 · 清理'}[w.stage];b.textContent=(i+1)+' · '+stamp;});
      liveButtons.get('order').disabled=count!==wells.length;
    }
  }
  function grill(i){say(grillClick(wells,i,kind));refresh();}
  if(interior){
    if(kind==='manager'){makeBtn('detect','巡查抓痞老板',()=>{resetInterior('detect');say('查看柜台和保险箱周围。');});makeBtn('audit','监督两名员工',()=>{resetInterior('audit');say('先去后厨，检查海绵宝宝的出餐。');});}
    makeBtn('route','走向任务点',()=>{const s=currentStop();if(s)navTo(spots[s]);focusless();});
    makeBtn('interact','互动 [E]',act);
    makeBtn('reset','重开本轮',()=>{resetInterior();say('已重开。');});
  }else if(grilling){
    wells.forEach((_,i)=>makeBtn('well'+i,'',()=>grill(i)));
    makeBtn('order',kind==='camp'?'一起吃烧烤':'打包装盒并售出',()=>{
      if(!wells.every(w=>w.stage==='done'))return;
      if(kind==='camp'){eatUntil=elapsed+4;say('五位朋友一起开餐。');}
      else{boxCount++;say('已交给客人，第 '+boxCount+' 盒'+reward(28,'章鱼哥 · 章鱼小丸子'));}
      wells=makeGrill(kind==='camp'?4:6);refresh();
    });
  }else{
    for(let i=0;i<4;i++){const l=document.createElement('div');l.className='beat-lane';l.dataset.symbol=notes[i];rhythm.append(l);lanes.push(l);makeBtn('lane'+i,notes[i],()=>hit(i));}
    makeBtn('start','开始演出',async()=>{
      if(running)return;chart=createChart();score=combo=bestCombo=0;paid=false;running=true;clockStart=performance.now()+160;
      try{audio??=new AudioContext();await audio.resume();if(running)music=audioMusic(audio);}catch{}
      say('箭头到判定线时按对应方向键。');focusless();
    });
    title('四键节奏演出','方向键 / WASD · 跟着节拍按 ← ↓ ↑ →');
  }
  function hit(lane){
    if(!running)return;
    const beatTime=music?.time()??(performance.now()-clockStart)/1000;
    const h=rhythmHit(chart,lane,beatTime);
    if(h){combo++;bestCombo=Math.max(bestCombo,combo);score+=(h==='PERFECT'?100:65)+Math.min(25,combo);feedbackAt=elapsed;lanes[lane].classList.add('hit');say(h+' · '+combo+' 连击');}
  }
  function input(event){
    if(event.code==='Escape')return;
    if(concert&&event.code in key2lane){event.preventDefault();if(!event.repeat)hit(key2lane[event.code]);return;}
    if(!interior)return;
    if(event.code==='KeyE'){event.preventDefault();if(!event.repeat)act();return;}
    if(event.code in key2lane){event.preventDefault();drivingKey.add(key2lane[event.code]);target=null;}
  }
  function release(e){if(e.code in key2lane)drivingKey.delete(key2lane[e.code]);}
  const blur=()=>drivingKey.clear();
  const point=e=>{if(grilling){const hit=view.hit(e);if(hit!==undefined)grill(hit);}};
  document.addEventListener('keydown',input);document.addEventListener('keyup',release);window.addEventListener('blur',blur);stage.addEventListener('click',point);
  function position(a,dx,dz){
    const g={x:clamp(a.x+dx,-6.45,6.45),z:clamp(a.z+dz,-4.18,4.4)};
    if(clearPath(a,g,.18)){a.x=g.x;a.z=g.z;return;}
    if(clearPath(a,{x:g.x,z:a.z},.18))a.x=g.x;
    if(clearPath(a,{x:a.x,z:g.z},.18))a.z=g.z;
  }
  const actorAt=(id,path)=>({id,...path,yaw:Math.atan2(path.fx,path.fz)});
  let lastHUD=-2;
  function frame(now){
    const real=Math.max(0,(now-prev)/1000),dt=Math.min(.105,real);prev=now;elapsed+=dt;
    let state={};
    if(interior){
      if(!outcome)runT+=dt;
      let dx=Number(drivingKey.has(3))-Number(drivingKey.has(0)),dz=Number(drivingKey.has(1))-Number(drivingKey.has(2));
      if(target?.length){const p=target[0],d=distance(p,avatar);if(d<.16)target.shift();else{dx=p.x-avatar.x;dz=p.z-avatar.z;}}
      const length=Math.hypot(dx,dz);avatar.moving=length>.001&&!outcome;
      if(avatar.moving){avatar.yaw=Math.atan2(dx,dz);position(avatar,dx/length*3.65*dt,dz/length*3.65*dt);}
      const guard=patrol('guard',runT),spy=patrol('spy',runT),crew=[avatar,actorAt('c01',patrol('chef',runT))];
      if(selected!=='c02')crew.push(actorAt('c02',patrol('waiter',runT)));
      if(selected!=='c04')crew.push(actorAt('c04',guard));
      if(selected!=='c05')crew.push(actorAt('c05',spy));
      if(kind==='stealth'&&!outcome){
        attention=clamp(attention+(visible(guard,avatar)?dt*1.12:-dt*.52),0,1);
        if(attention>=1){outcome='被蟹老板发现，行动失败。';say(outcome);}
      }
      const stop=currentStop();state={actors:crew,pin:stop?spots[stop]:null,carry:kind==='service'&&order.stage==='deliver',guard:kind==='stealth'?guard:null};
    }else if(grilling){if(!document.hidden)grillTick(wells,Math.min(real,3));state={wells,eating:elapsed<eatUntil};}
    else {
      const clock=music?.time()??(now-clockStart)/1000;state.beat=running?clock:elapsed;
      if(running){
        chart.forEach(n=>{if(!n.status&&n.t<clock-.22){n.status='MISS';combo=0;}});
        if(elapsed-feedbackAt>.21)lanes.forEach(l=>l.classList.remove('hit'));
        lanes.forEach((l,i)=>{
          l.replaceChildren();for(const n of chart){if(n.lane!==i||n.status)continue;const d=n.t-clock;if(d>2||d<-.23)continue;
            const a=document.createElement('div');a.className='beat-note';a.textContent=notes[i];a.style.top=(80-d*40)+'%';l.append(a);}
        });
        title('演出积分 '+score+' · '+combo+' 连击','箭头抵达判定线时按键。最好连击 '+bestCombo);
        if(clock>chart.at(-1).t+1){running=false;music?.close();music=null;
          const earned=score>=900?Math.min(48,15+Math.floor(score/125)):0;
          say('演出完成 · '+score+' 分'+(earned?reward(earned,'泡泡音乐节 · 演出收入'):' · 900 分起获得演出费'));}
      }
    }
    if(elapsed-lastHUD>.12){refresh();lastHUD=elapsed;}
    view.render(state,elapsed);raf=requestAnimationFrame(frame);
  }
  refresh();raf=requestAnimationFrame(frame);
  return {close(){cancelAnimationFrame(raf);running=false;music?.close();if(audio)void audio.close().catch(()=>{});document.removeEventListener('keydown',input);document.removeEventListener('keyup',release);window.removeEventListener('blur',blur);stage.removeEventListener('click',point);view.destroy();buttons.replaceChildren();rhythm.replaceChildren();stage.hidden=true;ui.hidden=true;$('activity-hint').textContent='';}};
}
