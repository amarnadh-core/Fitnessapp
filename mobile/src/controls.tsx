import React, {PropsWithChildren, useEffect} from 'react';
import {View, Text, TextProps, Pressable, StyleSheet, ViewStyle, StyleProp, Platform} from 'react-native';
import Animated, {useReducedMotion, useSharedValue, useAnimatedStyle, useAnimatedProps, withTiming,
  withSpring, withSequence, Easing} from 'react-native-reanimated';
import {BlurView} from 'expo-blur';
import Svg, {Path, Circle, Polyline} from 'react-native-svg';
import {color as c, space as s, radius as r, motion, layout as l, heavy} from './theme';

type Box = PropsWithChildren<{style?:StyleProp<ViewStyle>}>;
type Action = {label:string; onPress:()=>void};

export function Type({style,...props}:TextProps) {
  return <Text {...props} style={[heavy,{color:c.text,fontVariant:['tabular-nums']},style]}/>;
}

export function GlassCard({style,children}:Box) {
  const web = Platform.OS === 'web';
  return <View style={[l.glass,web && l.webBlur,style]}>
    {Platform.OS === 'android' && <View style={[StyleSheet.absoluteFill,{backgroundColor:c.surface2}]}/>}
    {Platform.OS === 'ios' && <BlurView intensity={22} tint="dark" style={StyleSheet.absoluteFill}/>}
    {children}
  </View>;
}

export function Tap({label,onPress,style,children}:Box & Action) {
  const scale = useSharedValue(1);
  const reduced = useReducedMotion();
  const anim = useAnimatedStyle(()=>({transform:[{scale:scale.value}]}));
  return <Pressable accessibilityLabel={label} accessibilityRole="button" onPress={onPress}
    onPressIn={()=>{if(!reduced) scale.value=withTiming(.97,{duration:motion.press})}}
    onPressOut={()=>{scale.value=withTiming(1,{duration:motion.press})}}
    style={{minHeight:s.touch,minWidth:s.touch,justifyContent:'center'}}>
    <Animated.View style={[style,anim]}>{children}</Animated.View>
  </Pressable>;
}

function ActionButton({label,onPress,primary,height=s.button}:Action & {primary:boolean;height?:number}) {
  return <Tap label={label} onPress={onPress} style={[l.action,{minHeight:height},primary ?
    [l.glow,{backgroundColor:c.volt}] : {backgroundColor:c.glassLight}]}>
    <Type style={{fontSize:s.routeText,fontWeight:'900',textTransform:'uppercase',letterSpacing:1,
      textAlign:'center',color:primary?c.voltInk:c.text}}>{label}</Type>
  </Tap>;
}
export const PrimaryButton = (p:Action & {height?:number}) => <ActionButton {...p} primary/>;
export const SecondaryButton = (p:Action & {height?:number}) => <ActionButton {...p} primary={false}/>;

export function Pill({style,children}:Box) {
  return <View style={[l.badge,style]}>{children}</View>;
}
export function Chip({label,onPress,selected}: Action & {selected:boolean}) {
  return <Tap label={label} onPress={onPress} style={[l.action,{backgroundColor:selected?c.active:c.glassLight,
    borderColor:selected?c.volt:c.line}]}>
    <Type style={[l.body,{color:selected?c.volt:c.text}]}>{label}</Type>
  </Tap>;
}
export function Coin({size=s.marker}:{size?:number}) {
  return <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={10} fill={c.gold} stroke={c.goldRim} strokeWidth={1.6}/>
    <Path fill={c.goldInk} d="M12 5 14 10 19 12 14 14 12 19 10 14 5 12 10 10Z"/>
  </Svg>;
}

export function CoinBadge({count,compact=false}:{count:number;compact?:boolean}) {
  const scale = useSharedValue(1);
  const reduced = useReducedMotion();
  const pop = useAnimatedStyle(()=>({transform:[{scale:scale.value}]}));
  const previous = React.useRef(count);
  useEffect(()=>{
    if(count > previous.current && !reduced) {
      scale.value=withSequence(withTiming(1.25,{duration:motion.pop/2}),withTiming(1,{duration:motion.pop/2}));
    }
    previous.current=count;
  },[count,reduced,scale]);
  const content = <Animated.View style={[l.row,{gap:s.tiny},pop]}>
    <Coin size={compact?s.icon:s.marker}/>
    <Type style={{color:compact?c.volt:c.gold,fontSize:compact?s.recValue:s.body,fontWeight:'900'}}>
      {compact?'+':''}{count}
    </Type>
    {!compact && <Type style={[l.caption,{fontWeight:'600'}]}>coins</Type>}
  </Animated.View>;
  return compact ? content : <Pill style={{minHeight:s.badge}}>{content}</Pill>;
}

export function Avatar({letter,accent,children}:PropsWithChildren<{letter:string;accent:string}>) {
  return <View style={[l.center,{height:s.avatar,width:s.avatar,borderRadius:r.pill,backgroundColor:accent,
    borderWidth:s.xxs,borderColor:c.bg}]}>
    <Type style={{color:c.bg,fontSize:s.chipText,fontWeight:'900'}}>{letter}</Type>{children}
  </View>;
}

export function ExpeditionPath({count}:{count:number}) {
  return <View accessibilityLabel={count+' of 6 nodes completed'} accessible style={[l.between,{marginHorizontal:s.lg}]}>
    <View style={{position:'absolute',width:'100%',height:s.xs,backgroundColor:c.line}}>
      <View style={{height:s.xs,backgroundColor:c.volt,width:(Math.min(6,Math.max(0,count))/6*100)+'%' as `${number}%`}}/>
    </View>
    {Array.from({length:6},(_,i)=><View key={i} style={[l.center,i<count && l.glow,{
      height:s.step,width:s.step,borderRadius:r.pill,borderWidth:s.hair,
      borderColor:i<count?c.volt:c.goldRim,backgroundColor:i<count?c.volt:c.surface}]}>
      <Svg width={s.iconSmall} height={s.iconSmall} viewBox="0 0 24 24">
        <Path d={i<count?'M4 12L10 18 20 6':'M12 4Q23 20 12 20Q1 20 12 4Z'}
          stroke={i<count?c.bg:c.gold} strokeWidth={i<count?3:2} fill="none" strokeLinecap="round"/>
      </Svg>
    </View>)}
  </View>;
}

const AnimatedCircle=Animated.createAnimatedComponent(Circle);
export function ProgressRing({count,total}:{count:number;total:number}) {
  const fraction = useSharedValue(0);
  const reduced = useReducedMotion();
  useEffect(()=>{
    fraction.value=reduced?count/total:withTiming(count/total,{duration:motion.sweep,easing:Easing.out(Easing.cubic)});
  },[count,total,reduced,fraction]);
  const props = useAnimatedProps(()=>({strokeDashoffset:276.46*(1-fraction.value)}));
  return <View style={l.center}>
    <Svg width={s.tabSpace} height={s.tabSpace} viewBox="0 0 100 100">
      <Circle cx="50" cy="50" r="44" stroke={c.line} strokeWidth="6" fill="none"/>
      <AnimatedCircle cx="50" cy="50" r="44" stroke={c.volt} strokeWidth="6" fill="none"
        rotation="-90" origin="50,50" strokeDasharray="276.46 276.46" animatedProps={props}/>
    </Svg>
    <Type style={[l.title,{position:'absolute'}]}>{count}/{total}</Type>
  </View>;
}
export function Sheet({children}:PropsWithChildren) {
  const offset=useSharedValue(64);
  const reduced=useReducedMotion();
  useEffect(()=>{offset.value=reduced?0:withSpring(0,motion.spring)},[reduced,offset]);
  const anim=useAnimatedStyle(()=>({transform:[{translateY:offset.value}]}));
  return <Animated.View style={[{maxHeight:'92%'},anim]}>
    <GlassCard style={[l.card,{borderRadius:r.sheet,backgroundColor:c.surface2}]}>
      <View style={{alignSelf:'center',height:s.xs,width:s.badge,backgroundColor:c.textMuted,borderRadius:r.pill}}/>
      {children}
    </GlassCard>
  </Animated.View>;
}
export function StatBlock({label,children}:PropsWithChildren<{label:string}>) {
  return <View style={[l.center,{flex:1,gap:s.xs}]}>
    {children}<Type style={[l.label,{fontSize:s.tabLabel,color:c.textMuted}]}>{label}</Type>
  </View>;
}
export function Toast({message}:{message:string}) {
  return <Pill style={{alignSelf:'center',minHeight:s.touch,backgroundColor:c.surface2}}>
    <Type accessibilityLiveRegion="polite" style={l.caption}>{message}</Type>
  </Pill>;
}
export function Sparkline({points}:{points:number[]}) {
  const max = Math.max(1,...points);
  const path = points.map((v,i)=>i*100/Math.max(1,points.length-1)+','+(30-v/max*28)).join(' ');
  return <Svg width="100%" height={s.xxl} viewBox="0 0 100 32" preserveAspectRatio="none">
    <Polyline points={'0,32 '+path+' 100,32'} fill={c.active}/>
    <Polyline points={path} stroke={c.volt} strokeWidth="2" fill="none"/>
  </Svg>;
}
