import {example} from './mock';
export type Mode='Walk'|'Run'|'Ride'|'Indoor';
export type Trip={mode:Mode;target:boolean;short?:boolean;place?:string;noTargets?:boolean;reachGate?:boolean};
export type Scenario='Checkpoint reached'|'Normal'|'Weak GPS'|'Offline finish'|'Empty squad'|'No targets';
export type Entry=Trip & {id:number;day:string;seconds:number;distance:number;coins:number;xp:number;
  contributed:boolean;pending:boolean;unlocked:boolean;skipped:boolean};
export const wardrobe=[
  {name:'Volt Cap',price:8},{name:'Trail Pack',price:15},
  {name:'Lavender Scarf',price:0},{name:'Waterfall Pin',price:20}
];
export type Group='demo'|'solo'|'created';
export interface Profile {
  week:string;
  name:string;goal:number;nextGoal:number|null;changeOn:string;
  group:Group;team:string;nodes:number;balance:number;xp:number;
  sessions:Entry[];owned:string[];equipped:string;blocked:string[];reports:string[];
  notifications:boolean;rest:string;souvenir:boolean;reactions:Record<string,string>;
  invite:string;expires:number;scenario:Scenario;creditDays:string[];indoorDays:string[];
  checkpointDays?:string[];
  earned:Record<string,number>; lastId:number;
}
// Reward and goal boundaries use UTC to match the Spring adventure API.
export const today=()=>new Date().toISOString().slice(0,10);
export function monday(day=today()) {
  const d=new Date(day+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  return d.toISOString().slice(0,10);
}
export function initial(name:string,goal:number,group:Group):Profile {
  return {week:monday(),name,goal,nextGoal:null,changeOn:'',group,team:'Trail friends',nodes:example.expedition,
    balance:example.balance,xp:example.xp,sessions:[],owned:[wardrobe[2].name],
    equipped:wardrobe[2].name,blocked:[],reports:[],notifications:false,rest:'',souvenir:false,
    reactions:{},invite:'',expires:0,scenario:'Normal',creditDays:[],indoorDays:[],earned:{},lastId:0};
}
export function settle(p:Profile,entry:Entry):Profile {
  if(!p.sessions.some(item=>item.id===entry.id)) return p;
  const next={...p};
  const {day,mode}=entry;
  const first=!p.creditDays.includes(day);
  const indoor=mode==='Indoor' && !p.indoorDays.includes(day);
  const bonus=entry.target && !entry.skipped && !p.checkpointDays?.includes(day);
  if(bonus) next.checkpointDays=[...(p.checkpointDays??[]),day];
  const amount=entry.noTargets && mode!=='Indoor' ? 0 : mode==='Indoor'?(indoor?2:0):example.pickups.filter(t=>entry.seconds>=t).length;
  const coins=Math.min(amount+(bonus?3:0),30-(p.earned[day]??0));
  const contributed=first && day>=monday() && p.group==='demo' && p.scenario!=='Empty squad';
  const unlocked=contributed && p.nodes===example.target-1;
  next.nodes=Math.min(example.target,p.nodes+Number(contributed));
  if(unlocked) next.souvenir=true;
  if(first) next.creditDays=[...p.creditDays,day];
  if(indoor) next.indoorDays=[...p.indoorDays,day];
  next.earned={...p.earned,[day]:(p.earned[day]??0)+coins};
  const xp=first?10:0;
  next.xp+=xp;
  next.balance+=coins;
  const saved={...entry,coins,xp,contributed,unlocked,pending:false};
  next.sessions=p.sessions.map(item=>item.id===entry.id?saved:item);
  return next;
}
export function complete(p:Profile,trip:Trip,seconds:number):Profile {
  const session={...trip,id:Math.max(Date.now(),p.lastId+1),day:today(),seconds,
    distance:trip.mode==='Indoor'?0:seconds/example.duration*example.kilometres*(trip.mode==='Ride'?3:trip.mode==='Run'?1.6:1),
    coins:0,xp:0,contributed:false,unlocked:false,pending:p.scenario==='Offline finish',skipped:trip.target && !(trip.reachGate && seconds>=example.duration)};
  const next={...p,sessions:[session,...p.sessions],lastId:session.id};
  return session.pending?next:settle(next,session);
}
export function reconcile(profile:Profile) {
  let next=profile;
  if(profile.week!==monday()) {
    next={...profile,week:monday(),nodes:profile.week?0:profile.nodes};
  }
  if(profile.changeOn && today()>=profile.changeOn) {
    next={...next,goal:profile.nextGoal??0,nextGoal:null,changeOn:''};
  }
  if(next.scenario!=='Offline finish') {
    for(const item of [...next.sessions].reverse()) if(item.pending) next=settle(next,item);
  }
  return next;
}
export function level(p:Profile) {
  return {level:example.level+Math.floor(p.xp/example.nextLevel),xp:p.xp%example.nextLevel};
}
export function squadNames(p:Profile) {
  return [p.name,...(p.group==='demo'?['Asha','Jonas'].filter(n=>!p.blocked.includes(n)):[])];
}
export function nextMonday() {
  const date=new Date(monday()+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+7);
  return date.toISOString().slice(0,10);
}
export type Change=(updates:Partial<Profile>)=>void;
