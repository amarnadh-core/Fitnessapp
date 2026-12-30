import {Trip} from './player';
import React,{useEffect,useState} from 'react';
import {View,ScrollView,useWindowDimensions} from 'react-native';
import {Type,Pill,PrimaryButton,SecondaryButton,Tap,StatBlock,CoinBadge} from './controls';
import {example,metrics} from './mock';
import {layout as l,color as c,space as s,radius as r} from './theme';
import {RouteMap} from './Map';

export function Recording({trip,weak,bonus,checkpointBonus,onExit}:{trip:Trip;checkpointBonus:boolean;weak:boolean;bonus:boolean;onExit:(seconds:number)=>void}) {
  const [elapsed,setElapsed]=useState(0);
  const [paused,setPaused]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const {target,mode}=trip;
  const indoor=mode==='Indoor';
  const duration=trip.short?180:example.duration;
  const done=elapsed>=duration;
  const {width,fontScale}=useWindowDimensions();
  const compact=width<360 || fontScale>1.1;
  const reached=target && trip.reachGate && done;
  const current=metrics(elapsed);
  if(reached && checkpointBonus) current.coins+=3;
  if(trip.noTargets) current.coins=0;
  const rate=mode==='Run'?1.6:mode==='Ride'?3:1;
  const paceSec=Math.round(example.duration/(example.kilometres*rate));
  const pace=current.pace==='—'?'—':Math.floor(paceSec/60)+"'"+String(paceSec%60).padStart(2,'0')+'"';
  useEffect(()=>{
    if(paused || done) return;
    const handle=setInterval(()=>setElapsed(n=>Math.min(n+example.step,duration)),example.tick);
    return ()=>clearInterval(handle);
  },[paused,done,duration]);
  return <ScrollView style={{backgroundColor:c.surface}} contentContainerStyle={{flexGrow:1,paddingHorizontal:s.recSide,
    paddingTop:s.status,paddingBottom:s.bottom}} showsVerticalScrollIndicator={false}>
    <View style={[l.between,{flexWrap:'wrap'}]}>
      <Type style={[l.label,{fontSize:s.caption,letterSpacing:2}]}>{mode}{target?' · '+example.checkpoint:''}</Type>
      {!indoor && <Pill style={{minHeight:s.statusHeight,backgroundColor:c.active,borderColor:c.activeEdge}}>
        <View style={[l.glow,{height:s.dot,width:s.dot,borderRadius:r.pill,backgroundColor:c.volt}]}/>
        <Type style={[l.label,{fontSize:s.chipText,color:c.volt,letterSpacing:.8}]}>{paused?'Paused':weak?'Weak GPS':'GPS ready'}</Type>
      </Pill>}
    </View>
    {weak&&!indoor&&!paused && <Type style={[l.body,{marginTop:s.md,color:c.coral}]}>GPS is weak. Your timer is still running.</Type>}
    <Type accessibilityLiveRegion="none" adjustsFontSizeToFit numberOfLines={1}
      style={[l.timer,{textAlign:'center',marginTop:s.statTop,marginBottom:s.statBottom,
        fontSize:compact?s.timer:s.hero}]}>{current.timer}</Type>
    {indoor ? <View style={[l.center,{gap:s.xl}]}>
      <Type style={l.title}>{trip.place}</Type>
      <Type style={l.caption}>{bonus?'First indoor session today: +2 coins':'Indoor session · Timer only'}</Type>
    </View> : <>
    <View style={[l.row,{borderColor:c.line,borderTopWidth:s.hair,borderBottomWidth:s.hair,
      minHeight:s.stat,flexDirection:fontScale>1.3?'column':'row'}]}>
      <StatBlock label="Kilometres">
        <Type style={{fontSize:s.recValue,fontWeight:'900'}}>{(elapsed/example.duration*example.kilometres*rate).toFixed(2)}</Type>
      </StatBlock>
      <View style={{alignSelf:'stretch',borderColor:c.line,borderLeftWidth:s.hair,borderRightWidth:s.hair,flex:1}}>
        <StatBlock label="Pace /km"><Type style={{fontSize:s.recValue,fontWeight:'900'}}>{pace}</Type></StatBlock>
      </View>
      <StatBlock label="Coins"><CoinBadge compact count={current.coins}/></StatBlock>
    </View>
    <View style={{marginTop:s.side,height:s.mapHeight,borderRadius:r.map,overflow:'hidden',
      borderColor:c.line,borderWidth:s.hair}}>
      <RouteMap target={target} progress={reached?1.1:current.fraction} coins={trip.noTargets?2:current.coins}/>
    </View>
    <Type style={[l.caption,{textAlign:'center',fontSize:s.copy,marginTop:s.lg,paddingHorizontal:s.lg}]}>
      {reached?'Checkpoint reached. Pause to finish.':trip.noTargets?'No pickups nearby. Your activity still counts.':done && target?'You turned back before Park Gate — pause to finish and see what changed.':
        'Coins collect automatically as you pass them — a gentle buzz confirms each one. No tapping while moving.'}
    </Type>
    </>}
    <View style={{flexGrow:1,minHeight:s.md}}/>
    {confirm ? <View style={l.stack}>
      <Type style={[l.body,{textAlign:'center'}]}>Discard this session?</Type>
      <PrimaryButton label="Keep session" onPress={()=>setConfirm(false)}/>
      <SecondaryButton label="Confirm discard" onPress={()=>onExit(0)}/>
    </View> : paused ? <View style={l.stack}>
      <PrimaryButton label="Resume" onPress={()=>setPaused(false)}/>
      <SecondaryButton label="Finish" onPress={()=>onExit(Math.max(elapsed,1))}/>
      <Tap label="Discard" onPress={()=>setConfirm(true)}>
        <Type style={[l.body,{color:c.coral,textAlign:'center'}]}>Discard</Type>
      </Tap>
    </View> : <PrimaryButton label="Pause" onPress={()=>setPaused(true)}/>}
  </ScrollView>;
}
