import React,{useEffect,useState} from 'react';
import {View,ScrollView,useWindowDimensions} from 'react-native';
import {Type,Pill,PrimaryButton,SecondaryButton,Tap,StatBlock,CoinBadge} from './controls';
import {example,metrics} from './mock';
import {layout as l,color as c,space as s,radius as r} from './theme';
import {RouteMap} from './Map';

export function Recording({target,onExit}:{target:boolean;onExit:(seconds:number)=>void}) {
  const [elapsed,setElapsed]=useState(0);
  const [paused,setPaused]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const done=elapsed>=example.duration;
  const {width,fontScale}=useWindowDimensions();
  const compact=width<360 || fontScale>1.1;
  const current=metrics(elapsed);
  useEffect(()=>{
    if(paused || done) return;
    const handle=setInterval(()=>setElapsed(n=>Math.min(n+example.step,example.duration)),example.tick);
    return ()=>clearInterval(handle);
  },[paused,done]);
  return <ScrollView style={{backgroundColor:c.surface}} contentContainerStyle={{flexGrow:1,paddingHorizontal:s.recSide,
    paddingTop:s.status,paddingBottom:s.bottom}} showsVerticalScrollIndicator={false}>
    <View style={[l.between,{flexWrap:'wrap'}]}>
      <Type style={[l.label,{fontSize:s.caption,letterSpacing:2}]}>Walk</Type>
      <Pill style={{minHeight:s.statusHeight,backgroundColor:c.active,borderColor:c.activeEdge}}>
        <View style={[l.glow,{height:s.dot,width:s.dot,borderRadius:r.pill,backgroundColor:c.volt}]}/>
        <Type style={[l.label,{fontSize:s.chipText,color:c.volt,letterSpacing:.8}]}>{paused?'Paused':'GPS ready'}</Type>
      </Pill>
    </View>
    <Type accessibilityLiveRegion="none" adjustsFontSizeToFit numberOfLines={1}
      style={[l.timer,{textAlign:'center',marginTop:s.statTop,marginBottom:s.statBottom,
        fontSize:compact?s.timer:s.hero}]}>{current.timer}</Type>
    <View style={[l.row,{borderColor:c.line,borderTopWidth:s.hair,borderBottomWidth:s.hair,
      minHeight:s.stat,flexDirection:fontScale>1.3?'column':'row'}]}>
      <StatBlock label="Kilometres">
        <Type style={{fontSize:s.recValue,fontWeight:'900'}}>{current.distance}</Type>
      </StatBlock>
      <View style={{alignSelf:'stretch',borderColor:c.line,borderLeftWidth:s.hair,borderRightWidth:s.hair,flex:1}}>
        <StatBlock label="Pace /km"><Type style={{fontSize:s.recValue,fontWeight:'900'}}>{current.pace}</Type></StatBlock>
      </View>
      <StatBlock label="Coins"><CoinBadge compact count={current.coins}/></StatBlock>
    </View>
    <View style={{marginTop:s.side,height:s.mapHeight,borderRadius:r.map,overflow:'hidden',
      borderColor:c.line,borderWidth:s.hair}}>
      <RouteMap target={target} progress={current.fraction} coins={current.coins}/>
    </View>
    <Type style={[l.caption,{textAlign:'center',fontSize:s.copy,marginTop:s.lg,paddingHorizontal:s.lg}]}>
      {done && target?'You turned back before Park Gate — pause to finish and see what changed.':
        'Coins collect automatically as you pass them — a gentle buzz confirms each one. No tapping while moving.'}
    </Type>
    <View style={{flexGrow:1,minHeight:s.md}}/>
    {confirm ? <View style={l.stack}>
      <Type style={[l.body,{textAlign:'center'}]}>Discard this session?</Type>
      <PrimaryButton label="Keep session" onPress={()=>setConfirm(false)}/>
      <SecondaryButton label="Confirm discard" onPress={()=>onExit(0)}/>
    </View> : paused ? <View style={l.stack}>
      <PrimaryButton label="Resume" onPress={()=>setPaused(false)}/>
      <SecondaryButton label="Finish" onPress={()=>onExit(elapsed)}/>
      <Tap label="Discard" onPress={()=>setConfirm(true)}>
        <Type style={[l.body,{color:c.coral,textAlign:'center'}]}>Discard</Type>
      </Tap>
    </View> : <PrimaryButton label="Pause" onPress={()=>setPaused(true)}/>}
  </ScrollView>;
}
