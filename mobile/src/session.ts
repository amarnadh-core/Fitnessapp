import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import {getRandomValues} from 'expo-crypto';
import {Platform} from 'react-native';
import {workoutId} from './workoutId';
import {api,entry,HttpError,Session} from './api';
import {Trip,Entry,Target} from './player';

export type Fix={latitude:number;longitude:number;accuracy:number};
type Sample={at:string;fix:Fix};
type Interval={start:string;end:string;samples:Sample[]};
type Start={pin?:Pick<Fix,"latitude"|"longitude">;clientId:string;mode:string;place?:string;checkpoint?:string};
type Upload={session:Start;intervals:Interval[]};
export type RecordingState={owner:string;goal?:Target;summary:Session;trip:Trip;offset:number;restored:boolean};
export function strength(place?:string){return place?.toUpperCase()}
export const modeKey=(mode:Trip['mode'])=>mode.toUpperCase();
export const networkDown=(e:unknown)=>e instanceof HttpError && e.status===0;
export const message=(e:unknown)=>e instanceof Error?e.message:'Could not complete the request.';

export async function allowGps(){
  if(Platform.OS==='web' && typeof window!=='undefined' && window.isSecureContext===false)
    throw new Error('GPS needs HTTPS in this browser. Open the installed Android app for GPS, or use the timer here.');
  if(Platform.OS==='web'){
    if(!navigator.geolocation)throw new Error('This browser cannot access GPS. Use the Android app.');
    return; // The browser requests permission with the actual position lookup.
  }
  if(!(await Location.hasServicesEnabledAsync()))
    throw new Error('Turn on Location Services in phone settings, then retry.');
  const current=await Location.getForegroundPermissionsAsync();
  const permission=current.granted?current:await Location.requestForegroundPermissionsAsync();
  if(!permission.granted)throw new Error(permission.canAskAgain?
    'Allow precise location while using the app to find checkpoints.':
    'In Settings, allow precise location for the app you opened. Then retry.');
}

export function toFix(coords:Location.LocationObjectCoords):Fix {
  const {latitude,longitude,accuracy}=coords;
  return {latitude,longitude,accuracy:accuracy===null||accuracy<0?100:Math.max(accuracy,1)};
}

// Display approximate positions immediately. Spring separately filters GPS fixes for rewards.
export async function locate(onFix?:(fix:Fix)=>void):Promise<Fix> {
  await allowGps();
  if(Platform.OS!=='web'){
    const last=await Location.getLastKnownPositionAsync({maxAge:300000}).catch(()=>null);
    if(last)onFix?.(toFix(last.coords));
  }
  let timer:ReturnType<typeof setTimeout>|undefined;
  const timeout=new Promise<never>((_,reject)=>{
    timer=setTimeout(()=>reject(new Error('Waiting for GPS. Move outside and tap the location button to retry.')),20000);
  });
  const result=await Promise.race([Location.getCurrentPositionAsync({
    accuracy:Location.Accuracy.High,mayShowUserSettingsDialog:true
  }),timeout]).catch(error=>{
    if(error?.code===1)throw new Error('Location blocked. Allow location for this site, then retry.');
    if(error?.code===2)throw new Error('Location unavailable. Turn on GPS and retry outside.');
    throw error;
  }).finally(()=>clearTimeout(timer));
  return toFix(result.coords);
}

export const PIN='@pin';
export const LOOP='@start';
export async function nearby(fix:Fix) {
  const items=await api<Target[]>('targets/nearby','POST',{latitude:fix.latitude,longitude:fix.longitude});
  return items.find(t=>t.target.kind==='CHECKPOINT');
}

export async function begin(trip:Trip,target:Target|undefined,offset:number):Promise<RecordingState> {
  if(trip.target && !target)throw new Error('Find a nearby checkpoint or choose free roam.');
  const body:Start={clientId:workoutId(getRandomValues(new Uint8Array(16))),mode:modeKey(trip.mode),place:strength(trip.place),
    checkpoint:trip.target?target?.id:undefined,
    pin:trip.target && target?.id===PIN?{latitude:target.target.latitude,longitude:target.target.longitude}:undefined};
  const summary=await api<Session>('sessions','POST',body);
  return {owner:'',summary,trip,offset,restored:false};
}
export function recover(summary:Session,offset:number):RecordingState {
  const {mode,target,place}=entry(summary);
  const goal=summary.pin?{id:PIN,straightLineMetres:0,target:{...summary.pin,name:'My checkpoint',kind:'CHECKPOINT' as const}}:undefined;
  return {owner:'',trip:{mode,target,place},summary,offset,restored:true,goal};
}
export const elapsedSeconds=(millis:number)=>Math.floor(Math.max(0,millis)/1000);
export function runningTime(activeMillis:number,since:number|null,now:number) {
  return activeMillis+(since===null?0:Math.max(0,now-since));
}

const prefix='fitness:finish:v2:';
function queuedKey(name:string){return prefix+(process.env.EXPO_PUBLIC_API_URL||'web')+':'+name}
export async function pending(name:string):Promise<Upload|null> {
  const data=await AsyncStorage.getItem(queuedKey(name));
  return data?JSON.parse(data):null;
}
export async function clearPending(name:string){await AsyncStorage.removeItem(queuedKey(name))}
export async function upload(name:string,body:Upload) {
  const receipt=await api<Session>('sessions/offline','POST',body);
  await clearPending(name);
  return receipt;
}

// Serialize location updates with transitions. Never bridge a pause with a distance segment.
export class Timeline {
  readonly initial:Session;
  private segments:Interval[]=[];
  private opened:number|null;
  private samples:Sample[]=[];
  private connected=true;
  private accepted:Session;
  private tail=Promise.resolve();
  private count=0;

  constructor(readonly state:RecordingState) {
    this.initial=this.accepted=state.summary;
    this.opened=this.initial.state==='RECORDING'?Date.parse(this.initial.startedAt):null;
  }
  private stamp(){return Date.now()+this.state.offset}
  private action(command:string){
    return api<Session>('sessions/'+this.initial.id+'/'+command,'POST',undefined,6500);
  }
  private close() {
    if(this.opened===null)return;
    const end=this.stamp();
    if(end>this.opened) this.segments.push({start:new Date(this.opened).toISOString(),
      end:new Date(end).toISOString(),samples:this.samples});
    this.samples=[];
    this.opened=null;
  }
  location(point:Fix,onReply:(data:Session)=>void,onError:(msg:string)=>void,captured=Date.now()) {
    if(this.opened===null)return;
    const at=Math.min(this.stamp(),Math.round(captured+this.state.offset));
    if(at<this.opened || (this.samples.length>0 && at<=Date.parse(this.samples[this.samples.length-1].at)))return;
    if(this.count<5000 && at>=this.opened) {
      this.samples.push({at:new Date(at).toISOString(),fix:point});this.count++;
    }
    if(!this.connected) return;
    this.tail=this.tail.then(async()=>{
      if(!this.connected)return;
      try{
        const summary=await api<Session>('sessions/'+this.initial.id+'/points','POST',point,5000);
        this.accepted=summary;
        onReply(summary);
      }catch(error){
        if(networkDown(error))this.connected=false;
        onError(networkDown(error)?'Offline · Finish to queue this session.':message(error));
      }
    });
  }
  async toggle(paused:boolean){
    await this.tail;
    if(!paused)this.close();
    if(this.connected){
      try{
        const next=await this.action(paused?'RESUME':'PAUSE');
        this.accepted=next;
        if(paused)this.opened=this.stamp();
        return next;
      }catch(error){
        if(!networkDown(error) || this.state.restored) {
          if(!paused)this.opened=this.stamp();
          throw error;
        }
        this.connected=false;
      }
    }
    if(this.state.restored)throw new Error('Reconnect to safely pause or resume this restored session.');
    if(paused)this.opened=this.stamp();
    const activeMillis=this.segments.reduce((sum,part)=>sum+Date.parse(part.end)-Date.parse(part.start),0);
    return {...this.accepted,activeMillis,state:paused?'RECORDING':'PAUSED'} as Session;
  }
  async discard(){
    await this.tail;
    await this.action('DISCARD');
  }
  async finish(owner:string):Promise<Session|null> {
    await this.tail;
    this.close();
    if(!this.connected && this.state.restored) return this.action('FINISH');
    if(this.connected){
      try{return await this.action('FINISH')}
      catch(err){if(!networkDown(err)||this.state.restored)throw err}
    }
    if(!this.segments.length)throw new Error('Resume for a moment before finishing.');
    const {clientId,mode,place,checkpoint,pin}=this.initial;
    const body={session:{clientId,mode,place,checkpoint,pin:pin??undefined},intervals:this.segments};
    await AsyncStorage.setItem(queuedKey(owner),JSON.stringify(body));
    return null;
  }
  receipt():Entry {
    const last=this.segments[this.segments.length-1];
    return {...entry(this.accepted),day:last.end.slice(0,10),pending:true};
  }
}
