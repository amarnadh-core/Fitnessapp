import React,{useState,useEffect} from 'react';
import {View,Platform,useWindowDimensions,StatusBar,BackHandler,AppState} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated,{FadeIn,FadeInRight,useReducedMotion} from 'react-native-reanimated';
import {Explore} from './src/Explore';
import {Recording} from './src/Recording';
import {FloatingTabs,Tab} from './src/Tabs';
import {Toast,Type,PrimaryButton} from './src/controls';
import {color as c,space as s,radius as r,layout as l,motion} from './src/theme';
import {Profile,Trip,Entry,initial,today,complete,reconcile,Change} from './src/player';
import {Play,Results,Route,Welcome} from './src/Journey';
import {Membership,Squad,Activity,Detail} from './src/Social';
import {You,Settings} from './src/Profile';

type Scene=Exclude<Tab,'Play'>;
const key='move-together.preview.v1';
let storageQueue=Promise.resolve();
function Preview() {
  const [ready,loaded]=useState(false);
  const [player,setPlayer]=useState<Profile|null>(null);
  const [screen,setScreen]=useState<Scene>('Explore');
  const [stack,push]=useState<Detail[]>([]);
  const [trip,record]=useState<Trip|null>(null);
  const [sheet,play]=useState(false);
  const [result,showResult]=useState(false);
  const [selected,select]=useState<Entry>();
  const [notice,setNotice]=useState('');
  const [failure,fail]=useState(false);
  const reduced=useReducedMotion();
  const detail=stack[stack.length-1];
  useEffect(()=>{
    let disposed=false;
    AsyncStorage.getItem(key).then(data=>{
      if(!disposed && data) setPlayer(reconcile(JSON.parse(data) as Profile));
    }).catch(()=>fail(true)).finally(()=>{if(!disposed)loaded(true)});
    return ()=>{disposed=true};
  },[]);
  useEffect(()=>{
    if(!ready) return;
    storageQueue=storageQueue.then(async()=>{
      if(player) await AsyncStorage.setItem(key,JSON.stringify(player));
      else if(!failure) await AsyncStorage.removeItem(key);
    }).catch(()=>fail(true));
  },[player,ready]);
  useEffect(()=>{
    if(!notice) return;
    const h=setTimeout(()=>setNotice(''),2600);
    return ()=>clearTimeout(h);
  },[notice]);
  useEffect(()=>{
    const active=AppState.addEventListener('change',next=>{
      if(next==='active') setPlayer(current=>current && reconcile(current));
    });
    return ()=>active.remove();
  },[]);
  function back(){push(history=>history.slice(0,-1))}
  function open(key:Detail){push(history=>[...history,key])}
  function go(name:Tab) {
    if(name==='Play'){play(true);return}
    setScreen(name);push([]);showResult(false);play(false);
  }
  function start(input:Trip) {
    if(!player)return;
    play(false);setNotice('');record({...input,noTargets:player.scenario==='No targets',reachGate:player.scenario==='Checkpoint reached'});
  }
  useEffect(()=>{
    const handler=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(trip) return true;
      if(sheet) play(false);
      else if(detail) back();
      else if(screen!=='Explore'||result) go('Explore');
      else return false;
      return true;
    });
    return ()=>handler.remove();
  },[screen,detail,trip,sheet,result]);

  if(!ready)return <View style={[l.fill,l.center]}><Type>Loading…</Type></View>;
  if(!player)return <View style={l.fill}>
    {failure && <Type style={[l.caption,{color:c.coral}]}>Device storage unavailable. Changes may be temporary.</Type>}
    <Welcome enter={(name,goal,group)=>{setPlayer(initial(name,goal,group));go('Explore')}}/>
  </View>;
  const change:Change=updates=>setPlayer(current=>current && reconcile({...current,...updates}));
  const props={player,change,open,back,notify:setNotice};
  function body(p:Profile) {
    if(trip) return <Recording trip={trip} weak={p.scenario==='Weak GPS'}
      checkpointBonus={!p.checkpointDays?.includes(today())} bonus={!p.indoorDays.includes(today())} onExit={seconds=>{
        record(null);
        if(!seconds){setNotice('Session discarded.');return}
        setPlayer(complete(p,trip,seconds));
        push([]);showResult(true);
      }}/>;
    if(result && p.sessions.length) return <Results player={p} item={p.sessions[0]}
      done={()=>go('Explore')}
      reconnect={()=>{change({scenario:'Normal'});setNotice('Rewards updated.')}}
      view={()=>go('Squad')}/>;
    if(detail==='route') return <Route start={start} empty={p.scenario==='No targets'}
      report={()=>open('report')} back={back}/>;
    if(detail==='join'||detail==='manage'||detail==='invite')return <Membership {...props} view={detail}/>;
    if(detail)return <Settings {...props} view={detail} selected={selected}
      back={detail==='states'?()=>go('Explore'):back}
      remove={()=>{setPlayer(null);select(undefined);go('Explore');setNotice('')}}/>;
    switch(screen){
      case 'Explore': return <Explore player={p} start={target=>start({mode:'Walk',target})}
        onTab={go} onInfo={name=>{
          if(name==='center'){setNotice('Centered on your position.');return}
          open(name==='report'?'report':'route');
        }}/>;
      case 'Squad':return <Squad {...props}/>;
      case 'Activity':return <Activity {...props}/>;
      case 'You':return <You {...props} select={item=>{select(item);open('session')}}/>;
    }
  }
  return <View style={l.screen}>
    <Animated.View pointerEvents={sheet?'none':'auto'} accessibilityElementsHidden={sheet}
      importantForAccessibility={sheet?'no-hide-descendants':'auto'} key={trip?'record':result?'results':detail||screen} style={l.fill}
      entering={reduced?undefined:FadeInRight.withInitialValues({transform:[{translateX:s.md}]}).duration(motion.change)}>
      {body(player)}
    </Animated.View>
    {!sheet && !trip && !result && !detail && screen!=='Explore' && <FloatingTabs active={screen} onTab={go}/>}
    {sheet && <Play profile={player} start={start} close={()=>play(false)} change={change}/>}
    {(!!notice||failure) && <View pointerEvents="none" style={[l.fixed,{top:s.status}]}>
      <Toast message={failure?'Could not save changes to this device.':notice}/>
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
        <Preview/>
        {frame && <View pointerEvents="none" style={{position:'absolute',top:s.frameTop,alignSelf:'center',
          width:s.notch,height:s.bottom,borderRadius:r.pill,backgroundColor:c.night}}/>}
      </View>
    </View>
  </View>;
}
