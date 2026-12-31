import {PermissionsAndroid,Platform} from 'react-native';
import * as Location from 'expo-location';
import * as Tasks from 'expo-task-manager';
import {allowGps,message} from './session';

const TASK='outdoor-workout-gps-v1';
const android=Platform.OS==='android';
type Sink={
  fix:(position:Location.LocationObject)=>void;
  warn:(message:string)=>void;
  status:(label:string)=>void;
};
let listener:Sink|undefined;
let pending=Promise.resolve();

// Start, pause and finish can overlap an Android permission dialog. Order the native changes.
function serial(action:()=>Promise<void>){
  const next=pending.then(action);
  pending=next.catch(()=>{});
  return next;
}
async function stopService(){
  if(android && await Location.hasStartedLocationUpdatesAsync(TASK)){
    await Location.stopLocationUpdatesAsync(TASK);
  }
}

if(android && !Tasks.isTaskDefined(TASK)){
  Tasks.defineTask<{locations:Location.LocationObject[]}>(TASK,async({data,error})=>{
    const sink=listener;
    if(!sink){
      // A process restart must never send one workout's GPS to another user.
      await serial(async()=>{if(!listener)await stopService()});
      return;
    }
    if(error){sink.warn(error.message);return}
    for(const point of data?.locations??[])sink.fix(point);
  });
}

export function stopIdleTracking(){
  return serial(async()=>{if(!listener)await stopService()});
}

export function startTracking(sink:Sink) {
  let cancelled=false;
  let watch:Location.LocationSubscription|undefined;
  const settings={accuracy:Location.Accuracy.High,timeInterval:3000,distanceInterval:3};
  const started=(async()=>{
    await allowGps();
    if(cancelled)return;
    if(android){
      if(Number(Platform.Version)>=33){
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
          .catch(()=>undefined);
      }
      if(cancelled)return;
      return serial(async()=>{
        if(cancelled)return;
        listener=sink;
        try{
          // Start while visible. Android keeps this user-initiated service in the foreground
          // after the activity loses focus, without blanket "always" permission.
          await Location.startLocationUpdatesAsync(TASK,{
            ...settings,deferredUpdatesDistance:0,deferredUpdatesInterval:0,
            foregroundService:{notificationTitle:'Move Together · Workout in progress',
              notificationBody:'GPS is recording your route. Tap to pause or finish.',
              notificationColor:'#C8F542',killServiceOnDestroy:true}
          });
          if(!cancelled)sink.status('GPS active · Screen can lock');
          return;
        }catch(error){
          listener=undefined;
          await stopService().catch(()=>{});
          if(cancelled)return;
          sink.warn('Lock-screen tracking unavailable. Keep this screen open. '+message(error));
        }
        await foregroundOnly();
      });
    }
    await foregroundOnly();
  })();
  async function foregroundOnly(){
    if(cancelled)return;
    watch=await Location.watchPositionAsync(settings,point=>{if(!cancelled)sink.fix(point)},
      ()=>{if(!cancelled)sink.warn('GPS unavailable. Check precise location, then pause and resume to retry.')});
    if(cancelled)watch.remove();
    else sink.status('GPS · Keep this screen open');
  }
  let stopping:Promise<void>|undefined;
  function stop(){
    if(stopping)return stopping;
    cancelled=true;
    if(listener===sink)listener=undefined;
    // Never block the timer controls on an unanswered permission prompt.
    stopping=serial(async()=>{
      watch?.remove();
      await stopService();
    });
    return stopping;
  }
  return {started,stop};
}
