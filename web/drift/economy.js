const key='bikini-sandbox-wallet-1';
export const goods=[
  {id:'turbo',name:'加大氮气罐',price:36,description:'永久升级 · 氮气回充速度更快。'},
  {id:'paint',name:'深海蓝喷漆',price:24,description:'永久升级 · 为船车换上深海蓝车身。'},
  {id:'fins',name:'潮流脚蹼',price:30,description:'永久升级 · 提高水下水平游速。'},
];
export function createWallet(storage,profile='c01'){
  const slot=profile==='c01'?key:key+'-'+profile;
  let state={balance:0,items:[],ledger:[]};
  try{
    const s=JSON.parse(storage?.getItem(slot)||'null');
    if(s&&Number.isSafeInteger(s.balance)&&s.balance>=0&&Array.isArray(s.items)&&Array.isArray(s.ledger)){
      state={balance:s.balance,items:goods.filter(g=>s.items.includes(g.id)).map(g=>g.id),ledger:s.ledger.slice(0,20)};
    }
  }catch{}
  const record=(delta,label)=>{
    state.balance+=delta;state.ledger.unshift({delta,label,at:Date.now()});state.ledger.length=Math.min(state.ledger.length,20);
    try{storage?.setItem(slot,JSON.stringify(state));}catch{}
  };
  return {
    read:()=>({balance:state.balance,items:[...state.items],ledger:[...state.ledger]}),
    has:id=>state.items.includes(id),
    earn(amount,label){if(!Number.isSafeInteger(amount)||amount<=0)return false;record(amount,label);return true;},
    buy(id){const item=goods.find(g=>g.id===id);if(!item)return 'missing';if(state.items.includes(id))return 'owned';
      if(state.balance<item.price)return 'funds';state.items.push(id);record(-item.price,item.name);return 'ok';},
  };
}
export const labels={bottom:'底面包',patty:'肉饼',lettuce:'生菜',cheese:'芝士',tomato:'番茄',top:'上面包'};
export const orders=[
  {name:'经典蟹堡',guest:'派大星',model:'c02',base:18,items:['bottom','patty','lettuce','tomato','top']},
  {name:'芝士蟹堡',guest:'章鱼哥',model:'c03',base:22,items:['bottom','patty','cheese','lettuce','top']},
  {name:'全料蟹堡',guest:'珊迪',model:'c06',base:26,items:['bottom','patty','cheese','lettuce','tomato','top']},
];
export const minimumCook=2.5, burnTime=10;
export function makeOrder(index){return {recipe:orders[index%orders.length],stack:[],side:0,heated:[0,0],grill:false,ready:false,served:false};}
export function cookTick(state,dt){if(state.grill)state.heated[state.side]=Math.min(12,state.heated[state.side]+dt);}
export function kitchenAction(state,action){
  if(state.served)return {ok:false,text:'这一单已结账。'};
  if(action==='serve'){
    if(state.stack.length!==state.recipe.items.length)return {ok:false,text:'还没装好，按订单把剩余食材叠上。'};
    state.served=true;
    const tip=state.heated.every(t=>t<6)?4:0;
    return {ok:true,paid:state.recipe.base+tip,text:tip?'客人收餐并给了 ¥4 小费。':'客人已收餐并结账。'};
  }
  if(action==='discard'){
    state.grill=false;state.ready=false;state.side=0;state.heated=[0,0];
    state.stack=state.stack.filter(k=>k==='bottom');return {ok:true,text:'已清理台面，可以重做肉饼。'};
  }
  if(action==='raw'){
    if(state.grill||state.ready||state.stack.includes('patty'))return {ok:false,text:'这一单已经有一块肉饼。'};
    state.grill=true;return {ok:true,text:'肉饼已下锅。等一面煎熟再翻。'};
  }
  if(action==='flip'){
    if(!state.grill)return {ok:false,text:'先从冷藏盘取一块生肉饼。'};
    if(state.heated[state.side]<minimumCook)return {ok:false,text:'当前一面还没熟，再等一下。'};
    state.side^=1;return {ok:true,text:'翻面成功，继续煎另一面。'};
  }
  if(action!=='patty'&&!(action in labels))return {ok:false,text:'无效操作。'};
  const expected=state.recipe.items[state.stack.length];
  if(action!==expected)return {ok:false,text:expected?'这一步需要：'+labels[expected]+'。':'汉堡已完成，请出餐。'};
  if(action==='patty'&&!state.ready){
    if(!state.grill||state.heated.some(t=>t<minimumCook))return {ok:false,text:'两面都要煎熟，才能装进汉堡。'};
    if(state.heated.some(t=>t>=burnTime))return {ok:false,text:'这块煎焦了，请清台重做。'};
    state.grill=false;state.ready=true;
  }
  state.stack.push(action);return {ok:true,text:action==='top'?'汉堡完成，按铃送到客人手里。':'已放上'+labels[action]+'。'};
}
