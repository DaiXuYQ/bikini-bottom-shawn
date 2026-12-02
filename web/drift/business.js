import {goods,labels,makeOrder,cookTick,kitchenAction,minimumCook,burnTime} from './economy.js';
const $=id=>document.getElementById(id);
const button=(name,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',fn);return b;};
let kitchen, kitchenImport;
const controls=[['raw','生肉饼 ↓'],['flip','翻面'],['bottom','底面包'],['patty','铲起装盘'],['cheese','芝士'],['lettuce','生菜'],['tomato','番茄'],['top','上面包'],['serve','按铃出餐'],['discard','清台'],['next','接下一单']];
function ensureKitchen(){return kitchenImport??=import('./kitchen-scene.js');}
export async function openBusiness(kind,{wallet,models,onBalance,active}){
  if(kind==='store')return openStore(wallet,onBalance);
  const {createKitchen}=await ensureKitchen();
  if(!active())return null;
  const canvas=$('venue-canvas');kitchen??=createKitchen(canvas,models);
  return openWork(canvas,wallet,onBalance);
}
function openStore(wallet,onBalance){
  $('store-ui').hidden=false;$('venue-status').textContent='';
  const render=()=>{
    const snapshot=wallet.read();$('store-balance').textContent='可用余额 ¥'+snapshot.balance;
    $('store-items').replaceChildren();
    for(const item of goods){
      const row=document.createElement('article'),d=document.createElement('div'),title=document.createElement('strong'),desc=document.createElement('p');
      title.textContent=item.name;desc.textContent=item.description;d.append(title,desc);
      const b=button(wallet.has(item.id)?'已拥有':'¥'+item.price+' · 购买',()=>{
        const result=wallet.buy(item.id);onBalance();render();
        const msg=$('store-balance');msg.textContent+='　'+(result==='ok'?'已购买并自动装备 '+item.name:result==='funds'?'余额不足':'已拥有');msg.classList.add('store-notice');
        $('store-items').querySelector('[data-item='+item.id+']')?.focus();
      });
      b.dataset.item=item.id;b.disabled=wallet.has(item.id);row.append(d,b);$('store-items').append(row);
    }
    const ledger=$('ledger');ledger.replaceChildren();
    for(const entry of snapshot.ledger){
      if(!entry||typeof entry.label!=='string'||!Number.isFinite(entry.delta))continue;
      const li=document.createElement('li');li.textContent=(entry.delta>=0?'+':'−')+'¥'+Math.abs(entry.delta)+'　'+entry.label+' · '+new Date(entry.at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});ledger.append(li);
    }
    if(!ledger.childElementCount){const li=document.createElement('li');li.textContent='暂无收支。去蟹堡王交付一单就能赚到第一笔工资。';ledger.append(li);}
  };
  render();return {close(){}};
}
function openWork(canvas,wallet,onBalance){
  let index=0, order=makeOrder(index), running=true, last=performance.now(), raf=0, audio;
  const buttons=new Map(), list=$('recipe');
  function newOrder(){
    kitchen.setOrder(order);list.replaceChildren();
    $('ticket-code').textContent='ORDER · '+String(index+1).padStart(2,'0');
    $('ticket-name').textContent=order.recipe.name;$('ticket-guest').textContent=order.recipe.guest+' · ¥'+order.recipe.base+' 起';
    for(const key of order.recipe.items){const li=document.createElement('li');li.textContent=labels[key];list.append(li);}
    $('cook-alert').textContent='把生肉饼放上煎台。';refresh();
  }
  function refresh(){
    const {stack,grill,side,heated,served}=order, ready=heated.every(t=>t>=minimumCook), bad=heated.some(t=>t>=burnTime);
    $('cook-status').textContent=served?'订单已交付':bad?'煎台：焦了 · 请清台':grill?'煎台：第 '+(side+1)+' 面 '+heated[side].toFixed(1)+' 秒 · '+(ready?'可铲起装盘':heated[side]>=minimumCook?'可翻面':'煎制中'):'煎台空闲';
    $('work-balance').textContent='钱包 ¥'+wallet.read().balance;
    for(let i=0;i<list.children.length;i++)list.children[i].className=i<stack.length?'done':i===stack.length?'next':'';
    for(const [id,b] of buttons){b.hidden=id==='next'?!served:served;b.dataset.highlight=String(!served&&(id==='raw'&&!grill&&!order.ready||id==='flip'&&grill&&!ready&&heated[side]>=minimumCook||id===order.recipe.items[stack.length]&&(id!=='patty'||ready&&!bad)||id==='serve'&&stack.length===order.recipe.items.length||id==='discard'&&bad));}
  }
  function initAudio(){
    if(audio)return;
    try{
      const ctx=new AudioContext(),noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),samples=noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=(Math.random()-.5)*2*(Math.random()>.986?1:.19);
      const loop=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
      loop.buffer=noise;loop.loop=true;filter.type='bandpass';filter.frequency.value=2500;gain.gain.value=0;loop.connect(filter).connect(gain).connect(ctx.destination);loop.start();audio={ctx,gain};
    }catch{}
  }
  function advance(now){const dt=Math.max(0,(now-last)/1000);last=now;if(!document.hidden)cookTick(order,dt);return dt;}
  function action(id){
    if(!running)return;
    advance(performance.now());
    initAudio();if(audio?.ctx.state==='suspended')void audio.ctx.resume().catch(()=>{});
    if(id==='next'){if(order.served){order=makeOrder(++index);newOrder();buttons.get('raw')?.focus();}return;}
    const r=kitchenAction(order,id);$('cook-alert').textContent=r.text;
    if(r.ok)kitchen.animate(id,performance.now());
    if(r.paid){
      wallet.earn(r.paid,'蟹堡王 · '+order.recipe.name);onBalance();
      $('cook-alert').textContent=r.text+' 到账 ¥'+r.paid+'。';
      if(audio){const {ctx}=audio,o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;
        o.type='sine';o.frequency.value=923;g.gain.setValueAtTime(.056,t);g.gain.exponentialRampToValueAtTime(.001,t+.56);o.connect(g).connect(ctx.destination);o.start();o.stop(t+.6);}
    }
    refresh();if(r.paid)buttons.get('next')?.focus();
  }
  $('ingredients').replaceChildren();
  for(const [id,name] of controls){const b=button(name,()=>action(id));b.dataset.action=id;buttons.set(id,b);$('ingredients').append(b);}
  function click(e){const id=kitchen.hit(e);if(id)action(id);}
  canvas.addEventListener('click',click);
  $('work-ui').hidden=false;$('venue-status').textContent='';newOrder();
  let uiClock=0;
  function frame(now){
    if(!running)return;
    uiClock+=advance(now);
    if(uiClock>.087){refresh();uiClock=0;}
    if(audio)audio.gain.gain.setTargetAtTime(order.grill?.18:0,audio.ctx.currentTime,.09);
    kitchen.render(now);raf=requestAnimationFrame(frame);
  }
  function syncVisibility(){last=performance.now();}
  document.addEventListener('visibilitychange',syncVisibility);
  raf=requestAnimationFrame(frame);
  return {close(){running=false;cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',syncVisibility);canvas.removeEventListener('click',click);if(audio)void audio.ctx.close().catch(()=>{});}};
}
