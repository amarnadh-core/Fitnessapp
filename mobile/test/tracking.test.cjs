// Exercise the Android adapter with controlled permission prompts and task events.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const ts=require('typescript');

function fixture(permission=Promise.resolve(),rejectStart=false){
  let task,active=false;
  const events=[],positions=[];
  const sink={warn:text=>events.push(text),status:text=>events.push(text),fix:fix=>positions.push(fix.timestamp)};
  const modules={
    'react-native':{Platform:{OS:'android',Version:33},PermissionsAndroid:{
      PERMISSIONS:{POST_NOTIFICATIONS:'notify'},request:async()=>events.push('permission')}},
    'expo-location':{
      Accuracy:{High:4},
      hasStartedLocationUpdatesAsync:async()=>active,
      startLocationUpdatesAsync:async(name,settings)=>{
        if(rejectStart)throw new Error('service rejected');
        assert.ok(settings.foregroundService.notificationTitle);
        active=true;
        events.push('start');
      },
      stopLocationUpdatesAsync:async()=>{active=false;events.push('stop')},
      watchPositionAsync:async()=>({remove:()=>events.push('removed')})
    },
    'expo-task-manager':{isTaskDefined:()=>false,defineTask:(_,fn)=>{task=fn}},
    './session':{allowGps:()=>permission,message:error=>error.message}
  };
  const source=readFileSync('src/tracking.ts','utf8');
  const js=ts.transpileModule(source,{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS
  }}).outputText;
  const lib={};
  new Function('exports','require',js)(lib,name=>modules[name]);
  return {events,positions,start:()=>lib.startTracking(sink),
    batch:(...times)=>task({data:{locations:times.map(timestamp=>({timestamp}))}})};
}

test('Android service delivers batched route points, stops on pause and restarts on resume',async()=>{
  const phone=fixture();
  const first=phone.start();
  await first.started;
  await phone.batch(1,2,3);
  await Promise.all([first.stop(),first.stop()]);
  await phone.batch(4);
  const second=phone.start();
  await second.started;
  await phone.batch(5);
  await second.stop();
  assert.deepEqual(phone.positions,[1,2,3,5]);
  assert.deepEqual(phone.events.filter(v=>['start','stop'].includes(v)),['start','stop','start','stop']);
});

test('pausing with permission pending does not hang or leave a service running', {timeout:2500},async()=>{
  let grant;
  const phone=fixture(new Promise(resolve=>{grant=resolve}));
  const recording=phone.start();
  await recording.stop();
  grant();
  await recording.started;
  assert.deepEqual(phone.events,[]);
});

test('a rejected service warns the user and disposes its visible-screen fallback',async()=>{
  const phone=fixture(Promise.resolve(),true);
  const recording=phone.start();
  await recording.started;
  await recording.stop();
  assert.ok(phone.events.some(v=>v.includes('service rejected')));
  assert.equal(phone.events.at(-1),'removed');
});
