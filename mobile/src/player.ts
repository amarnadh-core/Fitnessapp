// View types for authenticated data. Only Spring can grant rewards or change progress.
export type Mode='Walk'|'Run'|'Ride'|'Indoor';
export type Trip={mode:Mode;target:boolean;short?:boolean;place?:string};
export type Group='member'|'solo';
export type Entry=Trip & {id:number;day:string;seconds:number;distance:number;coins:number;xp:number;
  contributed:boolean;unlocked:boolean;skipped:boolean;pending:boolean;key:string};
export type Member={username:string;days:string[];avatar:string|null};
export type Moment={id:number;username:string;day:string;counts:Record<string,number>;mine:string|null};
export type Target={id:string;straightLineMetres:number;target:{
  name:string;kind:'CHECKPOINT'|'COIN';latitude:number;longitude:number;
  surface?:string;access?:string;lighting?:string}};
export type Invite={id:string;expiresAt:string;token:string|null};
export type Item={item:string;name:string;price:number;owned:boolean;equipped:boolean};
export interface Profile {
  name:string;goal:number;nextGoal:number|null;changeOn:string;
  group:Group;team:string;nodes:number;total:number;balance:number;xp:number;level:number;today:string;
  sessions:Entry[];equipped:string;wardrobe:Item[];blocked:string[];achievements:string[];
  notifications:boolean;rest:string;souvenir:boolean;members:Member[];moments:Moment[];milestone:string|null;
  invites:Invite[];target?:Target;located:boolean;indoorBonus:boolean;coinsToday:number;
  week:{date:string;sessions:number;activeMillis:number;metres:number;rest:boolean}[];
}
export const today=()=>new Date().toISOString().slice(0,10);
export function monday(day=today()) {
  const d=new Date(day+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  return d.toISOString().slice(0,10);
}

export function level(p:Profile) {return {level:p.level,xp:p.xp}}
export function squadNames(p:Profile) {return p.members.map(member=>member.username)}
export function nextMonday() {
  const date=new Date(monday()+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+7);
  return date.toISOString().slice(0,10);
}

export type Mutation={
  path:string;method:'POST'|'PUT'|'DELETE';body?:unknown;after?:()=>void;
};
export type Change=(input:Mutation)=>void;
export function timer(seconds:number) {
  const pad=(n:number)=>String(n).padStart(2,'0');
  return pad(Math.floor(seconds/60))+':'+pad(seconds%60);
}
export function pace(seconds:number,km:number) {
  if(km<0.02)return '—';
  const rate=Math.round(seconds/km);
  return Math.floor(rate/60)+"'"+String(rate%60).padStart(2,'0')+'"';
}
export const displayName=(key:string)=>key.toLowerCase().split('_').map(word=>word[0].toUpperCase()+word.slice(1)).join(' ');
export const goalDays=(p:Profile)=>p.week.filter(day=>day.sessions>0).length;
