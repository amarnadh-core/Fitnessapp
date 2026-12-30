import React, {useEffect} from 'react';
import {View,StyleSheet} from 'react-native';
import Svg, {Path, Rect, Circle, Ellipse, Text, G, Defs, RadialGradient, Stop} from 'react-native-svg';
import Animated,{useAnimatedProps,useReducedMotion,useSharedValue,withRepeat,withTiming,Easing} from 'react-native-reanimated';
import {color as c,space as s,motion,fontMap} from './theme';

const Marker = Animated.createAnimatedComponent(G);
const Halo = Animated.createAnimatedComponent(Circle);

function Pickup({x,y,r=12}:{x:number;y:number;r?:number}) {
  const phase=useSharedValue(0);
  const reduced=useReducedMotion();
  useEffect(()=>{
    phase.value=reduced?0:withRepeat(withTiming(2*Math.PI,{duration:motion.bob,easing:Easing.linear}),-1);
  },[phase,reduced]);
  const bob=useAnimatedProps(()=>({transform:'translate('+x+' '+(y+3*Math.sin(phase.value+x))+')'}));
  return <Marker animatedProps={bob}>
    <Circle r={r*1.55} fill="url(#shine)"/>
    <Circle r={r} stroke={c.goldRim} strokeWidth="1.6" fill="url(#gold)"/>
    <Circle r={r-4} fill="none" stroke={c.goldInk} opacity={.55}/>
    <Path d="M0-7 1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8Z" fill={c.goldInk}/>
  </Marker>;
}
function Here({x,y,mini}:{x:number;y:number;mini:boolean}) {
  const fade=useSharedValue(.35);
  const reduced=useReducedMotion();
  useEffect(()=>{
    fade.value=reduced?.35:withRepeat(withTiming(.06,{duration:motion.bob/2}),-1,true);
  },[fade,reduced]);
  const props=useAnimatedProps(()=>({opacity:fade.value}));
  return <G transform={`translate(${x} ${y})`}>
    <Halo r={mini?17:24} fill={c.volt} animatedProps={props}/>
    <Circle r={mini?10:17} fill="none" stroke={c.volt} opacity={.4} strokeWidth={1.5}/>
    <Circle r={mini?9:10} fill={c.text} stroke={c.bg} strokeWidth={3}/>
  </G>;
}

function Gate({mini}:{mini:boolean}) {
  return <G transform={mini?'translate(140 84) scale(.9)':'translate(150 250)'}>
    <Path d="M0 0V-34" stroke={c.text} strokeWidth={3} strokeLinecap="round"/>
    <Path d="M0-34 L24-27 L0-19Z" fill={c.coral}/>
    <Circle r={6.5} fill={c.text} stroke={c.bg} strokeWidth={3}/>
    <Text fontFamily={fontMap} x={12} y={-4} fontSize={14} fontWeight="bold" fill={c.text}>Park Gate</Text>
    <Text fontFamily={fontMap} x={12} y={11} fontSize={9} fontWeight="bold" letterSpacing={1.6} fill={c.flagLabel}>CHECKPOINT · +3</Text>
  </G>;
}
function Trail({d,fraction=1}:{d:string;fraction?:number}) {
  return <G fill="none" stroke={c.volt} strokeLinecap="round">
    <Path d={d} strokeWidth={4} opacity={.25}/>
    <G strokeDasharray="136 136" strokeDashoffset={136*(1-fraction)}>
      <Path d={d} strokeWidth={14} opacity={.08}/>
      <Path d={d} strokeWidth={8} opacity={.18}/>
      <Path d={d} strokeWidth={3}/>
    </G>
  </G>;
}

// Local vector artwork from the supplied demo, with no location service or tile requests.
export function RouteMap({progress,coins=0,target=true}:{progress?:number;coins?:number;target?:boolean}) {
  const mini=progress!==undefined;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible={false}>
    <Svg width="100%" height="100%" preserveAspectRatio="xMidYMid slice"
      viewBox={mini?'0 0 350 238':'0 0 390 620'}>
      <Defs>
        <RadialGradient id="gold" cx="38%" cy="32%" r="80%">
          <Stop offset="0%" stopColor={c.bright}/><Stop offset="55%" stopColor={c.gold}/>
          <Stop offset="100%" stopColor={c.amber}/>
        </RadialGradient>
        <RadialGradient id="shine">
          <Stop offset="0%" stopColor={c.gold} stopOpacity={.8}/>
          <Stop offset="100%" stopColor={c.gold} stopOpacity={0}/>
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={c.mapGround}/>
      {mini ? <>
        <Ellipse cx={302} cy={66} rx={78} ry={56} fill={c.mapWater}/>
        <Path d="M0 172 Q90 132 180 166 T350 152 V238 H0 Z" fill={c.mapPark}/>
        <Path d="M-10 110 H360 M110 -10 V250" fill="none" stroke={c.mapRoad} strokeWidth={10}/>
        <Trail d="M110 215 Q118 170 112 140 Q108 112 132 84" fraction={progress*.86}/>
        {coins<1 && <Pickup x={115} y={178}/>}
        {coins<2 && <Pickup x={113} y={128}/>}
        {target && <Gate mini/>}
        <Here mini x={110+progress*22} y={215-progress*118}/>
      </> : <>
        <Path d="M0 118 Q95 88 175 128 T390 108 V0 H0 Z" fill={c.inset}/>
        <Ellipse cx="322" cy="302" rx="102" ry="84" fill={c.mapWater}/>
        <Path d="M-10 436 Q84 386 154 436 T306 476 L306 630 L-10 630 Z M38 182 Q122 150 192 202 T252 302 Q200 362 108 352 T28 282Z" fill={c.mapPark}/>
        <Path d="M-10 560 Q110 510 220 545 T400 520 M-10 585 Q110 535 220 570 T400 545 M-10 610 Q110 560 220 595 T400 570"
          stroke={c.lavender} opacity={.13} fill="none"/>
        <Path d="M-10 252 H400 M122 -10 V630 M-10 502 Q162 462 400 522 M252 -10 Q242 202 302 402 T342 630"
          stroke={c.mapRoad} strokeWidth={11} fill="none"/>
        <Path d="M-10 352 H400 M212 -10 V630" stroke={c.minor} strokeWidth={5} fill="none"/>
        {target && <>
        <Path d="M152 248 Q232 236 314 256" stroke={c.lavender} opacity={.55} strokeWidth={2.5}
          strokeDasharray="2 7" strokeLinecap="round" fill="none"/>
        <Trail d="M92 316 Q112 292 130 274 Q142 262 150 250"/></>}
        <Text fontFamily={fontMap} x={294} y={308} fontSize={s.copy} fill={c.lakeLabel}>Lake</Text>
        <Text fontFamily={fontMap} x={50} y={208} fontSize={s.footer} fill={c.parkLabel}>Riverside Park</Text>
        <Text fontFamily={fontMap} x={140} y={244} fontSize={s.label} fill={c.roadLabel}>Mill Lane</Text>
        <Text fontFamily={fontMap} x={128} y={494} fontSize={s.label} fill={c.roadLabel}>Station Road</Text>
        <Path d="M320 256v20 M328 254v24 M336 256v20" stroke={c.lavender} strokeWidth={3.5} strokeLinecap="round"/>
        <Path d="M324 256v22" stroke={c.volt} strokeWidth={3}/>
        <Ellipse cx={328} cy={284} rx={16} ry={5} fill={c.lavender} opacity={.35}/>
        <Text fontFamily={fontMap} x={328} y={303} textAnchor="middle" fontWeight="bold" fontSize={s.mini} fill={c.pale}>Waterfall</Text>
        {coins<2 && <><Pickup x={106} y={294} r={15}/><Pickup x={128} y={270} r={14}/>
        <Pickup x={50} y={300}/><Pickup x={248} y={312}/></>}
        {target && <Gate mini={false}/>}<Here mini={false} x={92} y={316}/>
      </>}
    </Svg>
  </View>;
}
