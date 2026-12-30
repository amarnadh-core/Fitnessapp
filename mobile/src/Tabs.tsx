import React from 'react';
import {View,StyleSheet} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import Animated,{useSharedValue,useAnimatedStyle,useReducedMotion,withTiming} from 'react-native-reanimated';
import {Type,Tap,GlassCard} from './controls';
import {layout as l,space as s,radius as r,color as c,motion} from './theme';

const icons = {
  Explore:'M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z M9 4v14M15 6v14',
  Squad:'M5.6 8.5a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0 -6.8 0 M3 20c.8-3.4 3-5 6-5s5.2 1.6 6 5 M15.5 5.6a3.4 3.4 0 0 1 0 5.9M17.8 15.4c1.7.7 2.8 2.2 3.2 4.6',
  Play:'M7 4.5v15l13-7.5Z',
  Activity:'M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H9l-5 4.5v-15Z',
  You:'M8.2 8a3.8 3.8 0 1 0 7.6 0a3.8 3.8 0 1 0 -7.6 0 M4.5 20.5c1-3.8 3.9-5.7 7.5-5.7s6.5 1.9 7.5 5.7'
};
export type Tab=keyof typeof icons;
const tabs=Object.keys(icons) as Tab[];

export function FloatingTabs({active,onTab}:{active:Tab;onTab:(name:Tab)=>void}) {
  const left=useSharedValue(tabs.indexOf(active));
  const reduced=useReducedMotion();
  React.useEffect(()=>{
    left.value=reduced?tabs.indexOf(active):withTiming(tabs.indexOf(active),{duration:motion.change});
  },[active,left,reduced]);
  const width=useSharedValue(0);
  const indicator=useAnimatedStyle(()=>({transform:[{translateX:left.value*width.value}]}));
  return <View style={[l.fixed,{bottom:s.md}]}>
    <GlassCard style={[StyleSheet.absoluteFill,{borderRadius:r.tabs,backgroundColor:c.darkGlass}]}/>
    <View style={{padding:s.sm}}>
      <View style={l.row} onLayout={e=>{width.value=e.nativeEvent.layout.width/tabs.length}}>
        <Animated.View style={[StyleSheet.absoluteFill,{width:'20%',backgroundColor:c.active,borderColor:c.activeEdge,
          borderWidth:s.hair,borderRadius:r.highlight},indicator]}/>
        {tabs.map(name=>{
          const play=name==='Play';
          const tint=active===name||play?c.volt:c.textMuted;
          const size=play?s.icon:s.tabIcon;
          return <View key={name} style={{flex:1}}>
            <Tap label={name} onPress={()=>onTab(name)} style={[l.center,{minHeight:s.buttonCompact,gap:s.xs}]}>
              <View style={[l.center,play && [l.glow,{marginTop:s.tabLift,width:s.touch,height:s.touch,
                borderRadius:r.pill,backgroundColor:c.volt,borderWidth:s.edge,borderColor:c.bg}]]}>
                <Svg width={size} height={size} viewBox="0 0 24 24">
                  <Path d={icons[name]} fill={play?c.bg:'none'} stroke={play?'none':tint}
                    strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/>
                </Svg>
              </View>
              <Type style={[l.label,{color:tint,fontSize:s.tabLabel,letterSpacing:.6}]}>{name}</Type>
            </Tap>
          </View>;
        })}
      </View>
    </View>
  </View>;
}
