import React from 'react';
import {View,ScrollView,StyleSheet,useWindowDimensions} from 'react-native';
import Svg,{Path,Circle} from 'react-native-svg';
import {example as demo} from './mock';
import {space as s,layout as l,radius as r,color as c} from './theme';
import {GlassCard,PrimaryButton,SecondaryButton,Pill,Avatar,ExpeditionPath,CoinBadge,Tap,Type} from './controls';
import {RouteMap} from './Map';
import {FloatingTabs,Tab} from './Tabs';

function Expedition() {
  return <GlassCard style={{paddingHorizontal:s.lg,paddingVertical:s.md,gap:s.md}}>
    <View style={l.between}>
      <Type style={[l.label,{letterSpacing:1.6,fontWeight:'900'}]}>Waterfall expedition</Type>
      <Type style={l.caption}><Type style={{fontSize:s.body,fontWeight:'900',color:c.volt}}>{demo.expedition}</Type> of {demo.target} nodes</Type>
    </View>
    <ExpeditionPath count={demo.expedition}/>
    <View style={l.between}>
      <View style={l.row}>
        {demo.members.map((letter,i)=><View key={letter} style={{marginLeft:i?s.overlap:0}}>
          <Avatar letter={letter} accent={[c.volt,c.lavender,c.coral][i]}/>
        </View>)}
      </View>
      <Type style={{fontSize:s.footer,color:c.textMuted,flexShrink:1,textAlign:'right'}}>One more session to the waterfall</Type>
    </View>
  </GlassCard>;
}

function Header() {
  const expandedCopy = useWindowDimensions().fontScale > 1.1;
  return <View style={[l.between,{alignItems:'flex-start',paddingHorizontal:s.xxs}]}>
    <View style={{flex:1}}>
      <Type style={[l.title,{fontSize:s.greeting,lineHeight:s.title}]}>Good{'\n'}afternoon</Type>
      <Type style={[l.caption,{marginTop:s.xs,color:c.sub,width:expandedCopy?"100%":s.leadWidth,position:expandedCopy?"relative":"absolute",top:expandedCopy?0:s.button}]}>A short session is enough today.</Type>
    </View>
    <View style={[l.stack,{alignItems:'flex-end'}]}>
      <CoinBadge count={demo.balance}/>
      <Pill style={{backgroundColor:c.xp,borderColor:c.xpEdge,minHeight:s.xpHeight}}>
        <View style={{height:s.dot,width:s.dot,borderRadius:r.pill,backgroundColor:c.lavender}}/>
        <Type style={[l.label,{letterSpacing:.5,color:c.pale}]}>LV {demo.level} · {demo.xp}/{demo.nextLevel} XP</Type>
      </Pill>
    </View>
  </View>;
}

type ExploreProps = {start:(target:boolean)=>void;onTab:(tab:Tab)=>void;onInfo:(key:string)=>void};
export function Explore({start,onTab,onInfo}:ExploreProps) {
  const {fontScale,width}=useWindowDimensions();
  const expanded=fontScale>1.1 || width<360;
  return <View style={l.fill}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{flexGrow:1}}>
      <View style={{flexGrow:1,minHeight:s.minHeight,paddingBottom:s.tabSpace}}>
        <View style={[StyleSheet.absoluteFill,{bottom:s.tabSpace+s.mapShift}]}><RouteMap/></View>
        <View style={{paddingTop:s.top,paddingHorizontal:s.lg,gap:expanded?s.xl:s.mini}}>
          <Header/>
          <Expedition/>
        </View>
        <View style={{flexGrow:1,justifyContent:'flex-end',alignItems:'flex-end',
          minHeight:s.tabSpace,paddingRight:s.lg,paddingBottom:s.lg}}>
          <Tap label="Recenter map on your location" onPress={()=>onInfo('center')}>
            <GlassCard style={[l.center,{height:s.touch,width:s.touch,borderRadius:r.pill,backgroundColor:c.surface2}]}>
              <Svg width={s.tabIcon} height={s.tabIcon} viewBox="0 0 24 24" stroke={c.volt} strokeWidth="1.8" fill="none">
                <Circle cx={12} cy={12} r={3.2}/><Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" strokeLinecap="round"/>
              </Svg>
            </GlassCard>
          </Tap>
        </View>
        <GlassCard style={{marginHorizontal:s.md,marginBottom:s.md,borderRadius:r.route,
          paddingHorizontal:s.sheetInset,paddingTop:s.lg,paddingBottom:s.lg,minHeight:s.routeHeight}}>
          <Type style={[l.label,{color:c.volt}]}>Checkpoint · nearby route</Type>
          <View style={[l.between,{marginTop:s.sm,flexWrap:'wrap'}]}>
            <Tap label="Open Park Gate loop route details" onPress={()=>onInfo('details')}>
              <Type style={[l.title,{fontSize:s.routeTitle,letterSpacing:-.85}]}>{demo.checkpoint} loop</Type>
            </Tap>
            <Type style={{fontWeight:'900',fontSize:s.body,color:c.volt}}>≈ {demo.distance} m</Type>
          </View>
          <Type style={[l.caption,{marginTop:s.captionInset,marginBottom:s.md}]}>Straight-line to the checkpoint. Coins collect as you pass; Park Gate adds +3. Turning back still counts.</Type>
          <View style={{gap:s.sheetGap}}>
            <PrimaryButton height={s.buttonCompact} label="Start route" onPress={()=>start(true)}/>
            <SecondaryButton height={s.buttonCompact} label="Free roam — no target" onPress={()=>start(false)}/>
          </View>
          <View style={[l.between,{flexWrap:'wrap'}]}>
            <Tap label="Route details" onPress={()=>onInfo('details')}>
              <Type style={{color:c.volt,fontWeight:'800',fontSize:s.footer}}>Route details →</Type>
            </Tap>
            <Tap label="Report location" onPress={()=>onInfo('report')}>
              <Type style={{color:c.textMuted,textDecorationLine:'underline',fontSize:s.footer,fontWeight:'700'}}>Report location</Type>
            </Tap>
          </View>
        </GlassCard>
      </View>
    </ScrollView>
    <FloatingTabs active="Explore" onTab={onTab}/>
  </View>;
}
