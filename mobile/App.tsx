import React,{useEffect,useState,useRef} from 'react';
import {View,Platform,useWindowDimensions,StatusBar,BackHandler,AppState,ActivityIndicator} from 'react-native';
import Animated,{FadeInRight,useReducedMotion} from 'react-native-reanimated';
import {separation,Coordinate} from './src/tiles';
import {Explore} from './src/Explore';
import {stopIdleTracking} from './src/tracking';
import {Recording} from './src/Recording';
import {FloatingTabs,Tab} from './src/Tabs';
import {Toast,Type,PrimaryButton,SecondaryButton} from './src/controls';
import {color as c,space as s,radius as r,layout as l,motion} from './src/theme';
import {Profile,Trip,Entry,today,Change,Target,Invite} from './src/player';
import {Play,Results,Route,Welcome} from './src/Journey';
import {Membership,Squad,Activity,Detail} from './src/Social';
import {You,Settings} from './src/Profile';
import {api,restore,create,dashboard,entry,resetClient,Session} from './src/api';
import {RecordingState,begin,recover,locate,PIN,LOOP,nearby,pending,clearPending,upload,message,Fix} from './src/session';

type Scene=Exclude<Tab,'Play'>;
type Snapshot=Awaited<ReturnType<typeof dashboard>>;

function Adventure() {
  const [ready,loaded]=useState(false);
  const [failure,fail]=useState('');
  const [busy,wait]=useState(false);
  const lock=useRef(false);
  const [player,setPlayer]=useState<Profile|null>(null);
  const [screen,setScreen]=useState<Scene>('Explore');
  const [stack,push]=useState<Detail[]>([]);
  const [recording,record]=useState<RecordingState|null>(null);
  const [sheet,play]=useState(false);
  const [result,showResult]=useState<Entry>();
  const [selected,select]=useState<Entry>();
  const [notice,setNotice]=useState('');
  const [location,setLocation]=useState<Fix>();
  const [target,aim]=useState<Target>();
  const [queued,queue]=useState(false);
  const [invite,remember]=useState<Invite>();
  const offset=useRef(0);
  const reduced=useReducedMotion();
  const detail=stack[stack.length-1];

  function back(){push(history=>history.slice(0,-1))}
  function open(view:Detail){push(history=>[...history,view])}
  function go(tab:Tab) {
    if(tab==='Play'){play(true);return}
    if(player && !recording && !queued)void run(async()=>{await refresh()});
    setScreen(tab);push([]);showResult(undefined);play(false);
  }
  async function run(action:()=>Promise<void>) {
    if(lock.current)return;
    lock.current=true;wait(true);setNotice('');
    try{await action()}
    catch(e){setNotice(message(e))}
    finally{lock.current=false;wait(false)}
  }
  function accept(data:Snapshot) {
    offset.current=data.offset;
    setPlayer(data.player);
    return data.player;
  }
  async function refresh(){
    return accept(await dashboard());
  }
  async function reconnect(name:string){
    const stored=await pending(name);
    if(!stored){queue(false);return}
    const response=await upload(name,stored);
    queue(false);
    const p=await refresh();
    showResult(entry(response));
    if(response.capped)setNotice('Daily coin limit reached.');
    return p;
  }
  async function resumeProfile(){
    if(lock.current)return;
    lock.current=true;
    try{
      fail('');
      const name=await restore();
      if(!name){setPlayer(null);return}
      const stored=await pending(name);
      queue(!!stored);
      if(stored) {
        try{await reconnect(name);return}
        catch(e){setNotice(message(e))}
      }
      const data=await dashboard();
      accept(data);
      if(!data.active && data.player.group==='solo' && Platform.OS==='web' && window.location.hash.startsWith('#invite=')){
        setScreen('Squad');open('join');
      }
      if(data.active && !stored)record({...recover(data.active,data.offset),owner:data.player.name});
    }catch(e){fail(message(e))}
    finally{lock.current=false;loaded(true)}
  }
  useEffect(()=>{
    void stopIdleTracking().catch(()=>{});
    void resumeProfile();
  },[]);
  useEffect(()=>{
    if(!notice)return;
    const t=setTimeout(()=>setNotice(''),3900);
    return ()=>clearTimeout(t);
  },[notice]);
  useEffect(()=>{
    if(!player || recording)return;
    const sync=()=>{
      if(result && !result.pending)return;
      run(async()=>{
        if(queued)await reconnect(player.name);
        else {
          const data=await dashboard();
          accept(data);
          if(data.active)record({...recover(data.active,data.offset),owner:data.player.name});
        }
      });
    };
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')sync()});
    if(Platform.OS==='web')window.addEventListener('online',sync);
    const timer=setInterval(()=>{
      if(!sheet && !detail && (!result || result.pending))sync();
    },queued?15000:60000);
    return ()=>{
      subscription.remove();clearInterval(timer);
      if(Platform.OS==='web')window.removeEventListener('online',sync);
    };
  },[player?.name,recording,queued,detail,sheet,result]);
  useEffect(()=>{
    const handler=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(recording)return true;
      if(sheet)play(false);
      else if(detail)back();
      else if(screen!=='Explore'||result)go('Explore');
      else return false;
      return true;
    });
    return ()=>handler.remove();
  },[screen,detail,recording,sheet,result]);

  function welcome(name:string,days:number,inviteCode:string) {
    run(async()=>{
      await create(name);
      if(Platform.OS==='web' && window.location.hash.startsWith('#invite=')) {
        window.history.replaceState(null,'',window.location.pathname);
      }
      try{
        if(days)await api('me/goal','PUT',{days});
        if(inviteCode)await api('squad/join','POST',{token:inviteCode});
      }catch(error){
        setNotice('Profile created. '+message(error));
      }
      try{await refresh();go(inviteCode?'Squad':'Explore')}
      catch(e){fail(message(e))}
    });
  }
  const change:Change=({path,method,body,after})=>run(async()=>{
    const data=await api<Invite|undefined>(path,method,body);
    if(path==='squad/invites' && data?.token)remember(data);
    if(path==='squad/membership'||path==='squad/join'||path.startsWith('me/blocks/'))remember(undefined);
    try{await refresh()}
    catch{fail('Change saved. Reconnect to load your updated profile.');return}
    after?.();
  });
  const [gps,status]=useState('Finding your location…');
  const [recentre,center]=useState(0);
  const request=useRef(0);
  const locating=useRef(false);
  const selection=useRef(0);
  function placePin(point:Coordinate){
    selection.current++;
    aim({id:PIN,straightLineMetres:location?separation(location,point):0,
      target:{kind:'CHECKPOINT',name:'My checkpoint',...point}});
    setNotice('Checkpoint placed. Tap another spot to move it.');
  }
  function clearGoal(){
    selection.current++;
    aim(undefined);
  }
  async function findTargets(search=true){
    const job=++request.current;
    locating.current=true;
    const chosen=selection.current;
    status('Finding your location…');
    const display=(fix:Fix,cached=false)=>{
      if(job!==request.current)return;
      setLocation({...fix});
      status((cached?'Last location · ':fix.accuracy>30?'Approximate · ':'GPS · ')+'±'+Math.round(fix.accuracy)+' m');
    };
    try{
      const here=await locate(fix=>display(fix,true));
      if(job!==request.current)return;
      display(here);
      if(here.accuracy>30)setNotice('Map centred. Outdoor progress needs a fix within 30 m. Try outside.');
      if(!search)return;
      const checkpoint=await nearby(here);
      if(job!==request.current || chosen!==selection.current)return;
      aim(checkpoint);
      setNotice(checkpoint?.id===LOOP?'No verified checkpoint nearby. Try a loop or tap the map to set your own.':
        checkpoint?'Nearby checkpoint found.':'Tap the map to choose your destination.');
    }catch(e){
      if(job!==request.current)return;
      status(message(e));
      setNotice(message(e));
    }finally{
      if(job===request.current)locating.current=false;
    }
  }
  useEffect(()=>{
    if(!player || recording || screen!=='Explore' || detail || sheet || result)return;
    const check=()=>{void findTargets(false)};
    check();
    const app=AppState.addEventListener('change',state=>{if(state==='active' && !locating.current)check()});
    return ()=>{request.current++;app.remove()};
  },[player?.name,screen,recording,detail,sheet,result]);
  function start(input:Trip) {
    if(queued){setNotice('Sync your saved session before starting another.');return}
    run(async()=>{
      const snapshot=await dashboard();
      accept(snapshot);
      const active=snapshot.active;
      if(active){
        play(false);push([]);
        record({...recover(active,offset.current),owner:player!.name});
        setNotice('Restored your current recording.');
        return;
      }
      const next=await begin(input,target,offset.current);
      if(next.summary.state==='FINISHED'){await refresh();showResult(entry(next.summary));return}
      play(false);push([]);record({...next,owner:player!.name,goal:target});
    });
  }
  async function finish(summary:Session|null,discard:boolean) {
    record(null);
    if(discard){setNotice('Session discarded.');return}
    if(!summary){queue(true);go('Explore');setNotice('Saved on this device. Reconnect to sync.');return}
    const saved=entry(summary);
    showResult(saved);
    try{
      const p=await refresh();
      showResult({...saved,unlocked:!player?.souvenir && p.souvenir && saved.contributed});
    }catch(e){setNotice('Session saved. Reconnect to refresh rewards.')}
  }
  function remove(){
    if(!player)return;
    run(async()=>{
      await api('me','DELETE',{password:player.name});
      resetClient();setPlayer(null);select(undefined);remember(undefined);queue(false);
      clearGoal();setLocation(undefined);go('Explore');
      await clearPending(player.name);
    });
  }

  if(!ready)return <View style={[l.fill,l.center]}><ActivityIndicator color={c.volt}/></View>;
  if(failure)return <View style={[l.fill,l.center,{padding:s.side,gap:s.lg}]}>
    <Type style={l.body}>{failure}</Type>
    <PrimaryButton label="Reconnect" onPress={()=>{loaded(false);void resumeProfile()}}/>
  </View>;
  const props={player:{...player!,target,located:!!location},change,open,back,notify:setNotice};
  function body(p:Profile) {
    if(recording)return <Recording state={recording} bonus={p.indoorBonus} onExit={finish}/>;
    if(result)return <Results player={p} item={result} done={()=>go('Explore')} view={()=>go('Squad')}/>;
    if(detail==='route')return <Route start={start} goal={target} locate={()=>{back();clearGoal();void findTargets()}}
      report={()=>open('report')} back={back}/>;
    if(detail==='join'||detail==='manage'||detail==='invite')return <Membership {...props} view={detail} currentInvite={invite}/>;
    if(detail)return <Settings {...props} view={detail} selected={selected} remove={remove}/>;
    switch(screen){
      case 'Explore':return <Explore player={p} position={location} gps={gps} recentre={recentre}
        onPin={placePin} start={target=>start({mode:'Walk',target})}
        onTab={go} onInfo={name=>{
          if(name==='clear'){clearGoal();return}
          if(name==='center'){
            center(n=>n+1);
            if(locating.current)setNotice('Locating you…');else void findTargets(false);
            return;
          }
          if(name==='nearby'){clearGoal();void findTargets();return}
          open(name==='report' && p.target?'report':'route');
        }}/>;
      case 'Squad':return <Squad {...props}/>;
      case 'Activity':return <Activity {...props}/>;
      case 'You':return <You {...props} select={item=>{select(item);open('session')}}/>;
    }
  }
  const shown=player && props.player;
  return <View style={l.screen}>
    <Animated.View pointerEvents={sheet?'none':'auto'} accessibilityElementsHidden={sheet}
      importantForAccessibility={sheet?'no-hide-descendants':'auto'}
      key={recording?'record':result?'results':detail||screen} style={l.fill}
      entering={reduced?undefined:FadeInRight.duration(motion.change)}>
      {shown?body(shown):<Welcome enter={welcome}/>}
    </Animated.View>
    {!sheet && shown && !recording && !result && !detail && screen!=='Explore' && <FloatingTabs active={screen} onTab={go}/>}
    {sheet && shown && <Play profile={shown} start={start} close={()=>play(false)} change={change}/>}
    {busy && <View style={[l.fixed,{top:s.status}]}><ActivityIndicator color={c.volt}/></View>}
    {!!notice && <View pointerEvents="none" style={[l.fixed,{top:s.status}]}><Toast message={notice}/></View>}
    {queued && shown && !recording && <View style={[l.fixed,{top:s.status}]}>
      <SecondaryButton label="Sync saved session" onPress={()=>run(async()=>{await reconnect(shown.name)})}/>
    </View>}
  </View>;
}

export default function App() {
  const {width,height}=useWindowDimensions();
  const frame=Platform.OS==='web' && width>s.previewWidth+s.xl;
  return <View style={[l.fill,l.center]}>
    <StatusBar barStyle="light-content"/>
    <View style={frame?{width:s.previewWidth,height:Math.min(s.previewHeight,height),
        padding:s.frame,borderRadius:r.phone,backgroundColor:c.bezel}:{width:'100%',height:'100%'}}>
      <View style={[l.screen,frame && {borderRadius:r.screen}]}>
        <Adventure/>
        {frame && <View pointerEvents="none" style={{position:'absolute',top:s.frameTop,alignSelf:'center',
          width:s.notch,height:s.bottom,borderRadius:r.pill,backgroundColor:c.night}}/>}
      </View>
    </View>
  </View>;
}
