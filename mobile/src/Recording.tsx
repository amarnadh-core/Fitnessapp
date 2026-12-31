
import React,{useEffect,useState} from 'react';
import {View,ScrollView,useWindowDimensions} from 'react-native';
import {Type,Pill,PrimaryButton,SecondaryButton,Tap,StatBlock,CoinBadge} from './controls';
import {timer,pace as formatPace} from './player';
import {toFix,PIN,LOOP,RecordingState,Timeline,elapsedSeconds,runningTime,message} from './session';
import {api,Session} from './api';
import {startTracking} from './tracking';
import {separation} from './tiles';
import {Coordinate} from './Map';
import {layout as l,color as c,space as s,radius as r} from './theme';
import {RouteMap} from './Map';

type Props={
  state:RecordingState;bonus:boolean;onExit:(result:Session|null,discard:boolean)=>Promise<void>;
};
export function Recording({state,bonus,onExit}:Props) {
  const [log]=useState(()=>new Timeline(state));
  const [summary,setSummary]=useState(state.summary);
  const [since,setSince]=useState<number|null>(summary.state==='PAUSED'?null:Date.now());
  const [tick,refresh]=useState(Date.now);
  const tracker=React.useRef<ReturnType<typeof startTracking>|null>(null);
  const [retry,restart]=useState(0);
  const [fixPoint,showFix]=useState<Coordinate>();
  const [precision,accuracyLabel]=useState<number>();
  const [gpsState,gpsMode]=useState('');
  const [weak,setWeak]=useState(state.trip.mode!=='Indoor');
  const [warning,warn]=useState('');
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [trace,setTrace]=useState<Coordinate[]>([]);
  useEffect(()=>{
    if(!state.restored || state.trip.mode==='Indoor')return;
    let live=true;
    api<Coordinate[]>('sessions/'+state.summary.id+'/route').then(points=>{
      if(live)setTrace(recent=>[...points,...recent].slice(-5000));
    }).catch(()=>{if(live)warn('Could not load the earlier trace. Your timer is still available.')});
    return ()=>{live=false};
  },[state]);
  const paused=since===null;
  const {mode,target}=state.trip;
  const trip=state.trip;
  const indoor=mode==='Indoor';
  const reached=summary.reached;
  const loop=summary.checkpoint===LOOP;
  const origin=trace[0];
  const endpoint=loop && origin?{id:LOOP,straightLineMetres:0,target:{
    ...origin,kind:'CHECKPOINT' as const,name:'Return to start'
  }}:state.goal;
  const {width,fontScale}=useWindowDimensions();
  const compact=width<360 || fontScale>1.1;
  const [startAt,setStartAt]=useState(summary.activeMillis);
  const elapsed=elapsedSeconds(runningTime(startAt,since,tick));
  const distance=(summary.metres??0)/1000;
  const pace=formatPace(elapsed,distance);
  const current={timer:timer(elapsed),coins:summary.pickups};
  useEffect(()=>{
    if(paused)return;
    const interval=setInterval(()=>refresh(Date.now()),350);
    return ()=>clearInterval(interval);
  },[paused]);
  useEffect(()=>{
    if(indoor || paused)return;
    let stopped=false;
    gpsMode('Starting GPS…');
    let last=0;
    const slow=setTimeout(()=>{
      if(!stopped && !last)warn('Waiting for a GPS reading. Try outside or use Retry GPS.');
    },18000);
    const subscription=startTracking({
      fix:fix=>{
        if(stopped || fix.timestamp<=last || fix.timestamp<Date.parse(state.summary.startedAt)-state.offset-1000)return;
        clearTimeout(slow);
        last=fix.timestamp;
        const point=toFix(fix.coords);
        setWeak(point.accuracy>30);
        accuracyLabel(Math.round(point.accuracy));
        showFix(point);
        if(point.accuracy<=30)setTrace(path=>[...path.slice(-4999),point]);
        log.location(point,reply=>{if(!stopped)setSummary(reply)},warn,fix.timestamp);
      },
      warn:text=>{if(!stopped){setWeak(true);warn(text)}},
      status:label=>{if(!stopped)gpsMode(label)}
    });
    tracker.current=subscription;
    subscription.started.catch(error=>{if(!stopped){setWeak(true);warn(message(error))}});
    return ()=>{
      stopped=true;
      clearTimeout(slow);
      tracker.current=null;
      void subscription.stop().catch(error=>warn(message(error)));
    };
  },[paused,indoor,log,retry,state]);
  async function command(action:'toggle'|'discard'|'finish'){
    if(busy)return;
    setBusy(true);warn('');
    try{
      if(!paused && !indoor)await tracker.current?.stop();
      if(action==='toggle'){
        const reply=await log.toggle(paused);
        setSummary(reply);setStartAt(reply.activeMillis);
        const time=Date.now();
        refresh(time);setSince(reply.state==='PAUSED'?null:time);
      }else if(action==='discard'){
        await log.discard();
        await onExit(null,true);
      }else{
        await onExit(await log.finish(state.owner),false);
      }
    }catch(error){warn(message(error));if(!paused && !indoor)restart(n=>n+1)}
    finally{setBusy(false)}
  }
  return <ScrollView style={{backgroundColor:c.surface}} contentContainerStyle={{flexGrow:1,paddingHorizontal:s.recSide,
    paddingTop:s.status,paddingBottom:s.bottom}} showsVerticalScrollIndicator={false}>
    <View style={[l.between,{flexWrap:'wrap'}]}>
      <Type style={[l.label,{fontSize:s.caption,letterSpacing:2}]}>{mode}{target?' · '+(loop?'Return to start':summary.checkpoint===PIN?'My checkpoint':state.goal?.target.name??summary.checkpoint):''}</Type>
      {!indoor && <Pill style={{minHeight:s.statusHeight,backgroundColor:c.active,borderColor:c.activeEdge}}>
        <View style={[l.glow,{height:s.dot,width:s.dot,borderRadius:r.pill,backgroundColor:c.volt}]}/>
        <Type style={[l.label,{fontSize:s.chipText,color:c.volt,letterSpacing:.8}]}>{paused?'Paused':weak?(precision?'GPS ±'+precision+' m':'Finding GPS'):'GPS ±'+precision+' m'}</Type>
      </Pill>}
    </View>
    {weak&&!warning&&!indoor&&!paused && <Type style={[l.body,{marginTop:s.md,color:c.coral}]}>Waiting for accuracy within 30 m. The timer is running.</Type>}
    <Type accessibilityLiveRegion="none" adjustsFontSizeToFit numberOfLines={1}
      style={[l.timer,{textAlign:'center',marginTop:s.statTop,marginBottom:s.statBottom,
        fontSize:compact?s.timer:s.hero}]}>{timer(elapsed)}</Type>
    {indoor ? <View style={[l.center,{gap:s.xl}]}>
      <Type style={l.title}>{trip.place}</Type>
      <Type style={l.caption}>{bonus?'First indoor session today':'Indoor session · Timer only'}</Type>
    </View> : <>
    <View style={[l.row,{borderColor:c.line,borderTopWidth:s.hair,borderBottomWidth:s.hair,
      minHeight:s.stat,flexDirection:fontScale>1.3?'column':'row'}]}>
      <StatBlock label="Kilometres">
        <Type style={{fontSize:s.recValue,fontWeight:'900'}}>{distance.toFixed(2)}</Type>
      </StatBlock>
      <View style={{alignSelf:'stretch',borderColor:c.line,borderLeftWidth:s.hair,borderRightWidth:s.hair,flex:1}}>
        <StatBlock label="Pace /km"><Type style={{fontSize:s.recValue,fontWeight:'900'}}>{pace}</Type></StatBlock>
      </View>
      <StatBlock label="Coins"><CoinBadge compact count={current.coins}/></StatBlock>
    </View>
    <View style={{marginTop:s.side,height:s.mapHeight,borderRadius:r.map,overflow:'hidden',
      borderColor:c.line,borderWidth:s.hair}}>
      <RouteMap live trace={trace} marker={fixPoint} goal={target?endpoint:undefined}/>
    </View>
    <Type style={[l.caption,{textAlign:'center',fontSize:s.copy,marginTop:s.lg,paddingHorizontal:s.lg}]}>
      {reached?'Checkpoint reached. Pause to finish.':loop?(summary.leftOrigin?'Return within 20 m of the start flag.':'Move at least 50 m away from the start flag.'):target&&endpoint&&fixPoint?separation(fixPoint,endpoint.target)+' m to flag · Reach within 20 m.':target?'Waiting for the first GPS fix.':'Your GPS trace stays private. Pause or finish to stop tracking.'}
    </Type>
    </>}
    <View style={{flexGrow:1,minHeight:s.md}}/>
    {!indoor && !paused && !!gpsState && <Type style={[l.caption,{textAlign:'center',color:c.volt}]}>{gpsState}</Type>}
    {!!warning && !indoor && !paused && <SecondaryButton label="Retry GPS" onPress={()=>{warn('');restart(n=>n+1)}}/>}
    {!!warning && <Type accessibilityRole="alert" style={[l.body,{color:c.coral}]}>{warning}</Type>}
    {busy?<Type style={l.body}>Saving…</Type>:confirm ? <View style={l.stack}>
      <Type style={[l.body,{textAlign:'center'}]}>Discard this session?</Type>
      <PrimaryButton label="Keep session" onPress={()=>setConfirm(false)}/>
      <SecondaryButton label="Confirm discard" onPress={()=>command("discard")}/>
    </View> : paused ? <View style={l.stack}>
      <PrimaryButton label="Resume" onPress={()=>command("toggle")}/>
      <SecondaryButton label="Finish" onPress={()=>command("finish")}/>
      <Tap label="Discard" onPress={()=>setConfirm(true)}>
        <Type style={[l.body,{color:c.coral,textAlign:'center'}]}>Discard</Type>
      </Tap>
    </View> : <PrimaryButton label="Pause" onPress={()=>command("toggle")}/>}
  </ScrollView>;
}
