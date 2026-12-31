import {Platform} from 'react-native';
import type {Profile,Entry,Mode,Trip,Invite,Member,Moment,Item,Target} from './player';
import {displayName} from './player';

// Browser builds are served by Spring. Native builds must choose the backend explicitly.
const base=Platform.OS==='web'?'':process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/,'');
let csrf='';
let account='';
export class HttpError extends Error {
  constructor(public status:number,message:string){super(message)}
}

async function send<T>(path:string,method='GET',body?:unknown,timeout=16000):Promise<T> {
  if(base===undefined) throw new Error('Set EXPO_PUBLIC_API_URL to the Spring server before starting Expo.');
  const signal=new AbortController();
  const id=setTimeout(()=>signal.abort(),timeout);
  try {
    const headers:Record<string,string>={Accept:'application/json'};
    if(method!=='GET')headers['X-CSRF-TOKEN']=csrf;
    if(body!==undefined)headers['Content-Type']='application/json';
    let response:Response;
    try{
      response=await fetch(base+'/api/'+path,{method,headers,credentials:'include',
        signal:signal.signal,body:body===undefined?undefined:JSON.stringify(body)});
    }catch{
      throw new HttpError(0,'Cannot reach the workout server. Check that this phone and the server are on the same Wi-Fi.');
    }
    const raw=await response.text();
    if(!response.ok){
      const messages:Record<number,string>={
        400:'Check the values and try again.',401:'Session expired. Reconnect this device.',
        403:'This action is unavailable for your profile.',404:'This item is unavailable or expired.',
        409:path==='guest'?'Username taken. Please choose another name.':
          'This change conflicts with the current account state. Refresh and retry.'
      };
      throw new HttpError(response.status,messages[response.status]||'Server error. Try again.');
    }
    if(!raw)return undefined as T;
    if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Expected the Spring API. Open /mobile on the backend.');
    return JSON.parse(raw) as T;
  }finally{clearTimeout(id)}
}

async function session(){
  const data=await send<{username:string;token:string;mode:string}>('session');
  csrf=data.token;
  if(data.mode!=='guest') throw new Error('Enable username-only mode on the Spring server.');
  return data.username;
}

export async function restore() {
  let name=await session();
  if(!name) {
    try {await send('guest','POST',{});}
    catch(error) {
      if(error instanceof HttpError && error.status===404){account='';return ''}
      throw error;
    }
    name=await session();
    if(!name) throw new Error('Allow cookies so this device can remember you.');
  }
  if(account && account!==name) throw new Error('This device changed accounts. Reopen the app.');
  return account=name;
}
export async function create(name:string) {
  if(await session()) throw new Error('A profile is already open in another tab. Reload to continue.');
  await send('guest','POST',{username:name});
  if(await session()!==name) throw new Error('Allow session cookies before continuing.');
  account=name;
}
export function resetClient(){csrf='';account=''}
export async function api<T=void>(path:string,method='GET',body?:unknown,timeout?:number):Promise<T>{
  if(!account)throw new Error('Create a username first.');
  const expected=account;
  try{return await send<T>(path,method,body,timeout)}
  catch(error){
    if(!(error instanceof HttpError) || ![401,403].includes(error.status))throw error;
    if(await restore()!==expected) throw new Error('Reopen the app to restore your device profile.');
    return send<T>(path,method,body,timeout);
  }
}

export type Session={
  id:number;clientId:string;mode:'WALK'|'RUN'|'RIDE'|'INDOOR';place:string|null;
  checkpoint:string|null;pin?:{latitude:number;longitude:number}|null;state:'RECORDING'|'PAUSED'|'FINISHED'|'DISCARDED';
  startedAt:string;finishedAt:string|null;activeMillis:number;metres:number|null;
  pickups:number;reached:boolean;leftOrigin:boolean;coins:number;xp:number;contributed:boolean;capped:boolean;
};
type Dashboard={
  serverTime:string;active:Session|null;sessions:Session[];
  profile:{username:string;coins:number;level:number;xpInLevel:number;coinsToday:number;
    notifications:boolean;firstIndoorAvailable:boolean;goal:number|null;nextGoal:number|null;
    effectiveOn:string|null;week:Profile['week'];wardrobe:Omit<Item,'name'>[];souvenirs:string[];
    blocked:string[];achievements:string[]};
  squad:{name:string;members:Member[];expedition:{target:number;contributions:number;souvenirUnlockedOn:string|null}|null}|null;
  invites:Invite[];feed:{contributions:Moment[];milestone:string|null}|null;
};
export function entry(session:Session):Entry {
  const {mode,place,startedAt,finishedAt,checkpoint,activeMillis,metres,coins,xp,id,contributed,reached}=session;
  return {mode:displayName(mode) as Mode,place:place?displayName(place):undefined,id,
    target:!!checkpoint,day:(finishedAt??startedAt).slice(0,10),seconds:Math.floor(activeMillis/1000),
    distance:(metres??0)/1000,coins,xp,contributed,unlocked:false,skipped:!!checkpoint&&!reached,
    pending:false,key:session.clientId};
}

export async function dashboard(){
  const {profile:p,sessions,active,squad,feed,invites,serverTime}=await api<Dashboard>('mobile');
  if(p.username!==account) throw new Error('Profile changed. Reopen the app.');
  const today=serverTime.slice(0,10);
  const quest=squad?.expedition;
  const wardrobe=p.wardrobe.map(item=>({...item,name:displayName(item.item)}));
  const player:Profile={
    name:p.username,balance:p.coins,level:p.level,xp:p.xpInLevel,today,
    notifications:p.notifications,goal:p.goal??0,nextGoal:p.nextGoal,changeOn:p.effectiveOn??'',
    nodes:quest?.contributions??0,total:quest?.target??0,group:squad?'member':'solo',
    team:squad?.name??'',members:squad?.members??[],moments:feed?.contributions??[],
    milestone:feed?.milestone??null,invites,wardrobe,blocked:p.blocked,
    rest:p.week.find(d=>d.rest)?.date??'',week:p.week,
    sessions:sessions.map(entry),equipped:wardrobe.find(i=>i.equipped)?.name??'',
    achievements:p.achievements.map(displayName),souvenir:p.souvenirs.length>0,
    coinsToday:p.coinsToday,indoorBonus:p.firstIndoorAvailable,located:false
  };
  return {player,active,offset:Date.parse(serverTime)-Date.now()};
}
