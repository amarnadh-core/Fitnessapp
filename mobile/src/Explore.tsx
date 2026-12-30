import {Profile,level,today} from './player';
import React from 'react';
import {View,ScrollView,StyleSheet,useWindowDimensions} from 'react-native';
import Svg,{Path,Circle} from 'react-native-svg';
import {example as demo} from './mock';
import {space as s,layout as l,radius as r,color as c} from './theme';
import {GlassCard,PrimaryButton,SecondaryButton,Pill,Avatar,ExpeditionPath,CoinBadge,Tap,Type} from './controls';
import {RouteMap} from './Map';
import {FloatingTabs,Tab} from './Tabs';

function Expedition({player}:{player:Profile}) {
  const compact=useWindowDimensions().height<s.compactHeight;
  return <GlassCard style={{paddingHorizontal:s.lg,paddingVertical:s.md,gap:s.md}}>
    <View style={[l.between,{flexWrap:'wrap',gap:s.sm}]}>
      <Type style={[l.label,{letterSpacing:1.1,fontWeight:'900'}]}>Waterfall expedition</Type>
      <Type style={l.caption}><Type style={{fontSize:s.body,fontWeight:'900',color:c.volt}}>{player.nodes}</Type> of {demo.target} nodes</Type>
    </View>
    <ExpeditionPath count={player.nodes}/>
    {!compact && <View style={[l.between,{gap:s.lg}]}>
      <View style={l.row}>
        {[player.name[0].toUpperCase(),...(player.group==='demo' && player.scenario!=='Empty squad'?demo.members.slice(1):[])].map((letter,i)=><View key={i} style={{marginLeft:i?s.overlap:0}}>
          <Avatar letter={letter} accent={[c.volt,c.lavender,c.coral][i]}/>
        </View>)}
      </View>
      <Type style={{fontSize:s.footer,color:c.textMuted,flexShrink:1,textAlign:'right'}}>{player.nodes===demo.target?'Waterfall reached':player.group==='demo'&&player.scenario!=='Empty squad'?demo.target-player.nodes===1?'One more session to the waterfall':(demo.target-player.nodes)+' contributions left':'Your solo expedition'}</Type>
    </View>}
  </GlassCard>;
}

function Header({player}:{player:Profile}) {
  const hour=new Date().getHours();
  const greeting=hour<12?'morning':hour<18?'afternoon':'evening';
  const {width,fontScale}=useWindowDimensions();
  const narrow=width<360 || fontScale>1.1;
  return <View style={[l.between,{alignItems:'flex-start',paddingHorizontal:s.xxs,flexDirection:fontScale>1.25?'column':'row',gap:s.sm}]}>
    <View style={{flex:1}}>
      <Type adjustsFontSizeToFit style={[l.title,{fontSize:narrow?s.section:s.greeting,lineHeight:s.title}]}>Good{'\n'}{greeting}</Type>
      <Type numberOfLines={1} style={[l.caption,{marginTop:s.xs,color:c.sub}]}>{player.rest===today()?'Rest today. Progress stays.':'Ready, '+player.name+'?'}</Type>
    </View>
    <View style={[l.stack,{alignItems:'flex-end',flexDirection:fontScale>1.25?'row':'column',flexWrap:'wrap'}]}>
      <CoinBadge count={player.balance}/>
      <Pill style={{backgroundColor:c.xp,borderColor:c.xpEdge,minHeight:s.xpHeight}}>
        <View style={{height:s.dot,width:s.dot,borderRadius:r.pill,backgroundColor:c.lavender}}/>
        <Type style={[l.label,{letterSpacing:.5,color:c.pale}]}>LV {level(player).level} · {level(player).xp}/{demo.nextLevel} XP</Type>
      </Pill>
    </View>
  </View>;
}

type ExploreProps = {player:Profile;start:(target:boolean)=>void;onTab:(tab:Tab)=>void;onInfo:(key:string)=>void};
export function Explore({start,onTab,onInfo,player}:ExploreProps) {
  const {fontScale,width,height}=useWindowDimensions();
  const compact=height<s.compactHeight;
  const expanded=fontScale>1.1 || width<360;
  return <View style={l.fill}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{flexGrow:1}}>
      <View style={{flexGrow:1,minHeight:s.minHeight,paddingBottom:s.tabSpace}}>
        <View style={[StyleSheet.absoluteFill,{bottom:s.tabSpace+s.mapShift,top:compact?s.xl:s.sm}]}><RouteMap target={player.scenario!=='No targets'} coins={player.scenario==='No targets'?2:0}/></View>
        <View style={{paddingTop:compact?s.xxl:s.top,paddingHorizontal:s.side,gap:expanded?s.lg:s.md}}>
          <Header player={player}/>
          <Expedition player={player}/>
        </View>
        <View style={{flexGrow:1,justifyContent:'flex-end',alignItems:'flex-end',
          minHeight:compact?s.tabSpace+s.sm:s.stat+s.tabSpace,paddingRight:s.lg,paddingBottom:compact?s.sm:s.lg}}>
          <Tap label="Recenter map on your location" onPress={()=>onInfo('center')}>
            <GlassCard style={[l.center,{height:s.touch,width:s.touch,borderRadius:r.pill,backgroundColor:c.surface2}]}>
              <Svg width={s.tabIcon} height={s.tabIcon} viewBox="0 0 24 24" stroke={c.volt} strokeWidth="1.8" fill="none">
                <Circle cx={12} cy={12} r={3.2}/><Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" strokeLinecap="round"/>
              </Svg>
            </GlassCard>
          </Tap>
        </View>
        <GlassCard style={{marginHorizontal:s.lg,marginBottom:compact?s.md:s.lg,borderRadius:r.route,
          paddingHorizontal:s.sheetInset,paddingTop:s.lg,paddingBottom:compact?s.md:s.lg,gap:compact?s.xxs:s.xs}}>
          <Type style={[l.label,{color:c.volt}]}>{player.scenario==='No targets'?'Free roam':'Checkpoint · nearby route'}</Type>
          <View style={[l.between,{flexWrap:'wrap'}]}>
            <Tap label="Open Park Gate loop route details" onPress={()=>onInfo('details')}>
              <Type style={[l.title,{fontSize:s.routeTitle,letterSpacing:-.85}]}>{player.scenario==='No targets'?'Open map':demo.checkpoint+' loop'}</Type>
            </Tap>
            <Type style={{fontWeight:'900',fontSize:s.body,color:c.volt}}>{player.scenario==='No targets'?'':'≈ '+demo.distance+' m'}</Type>
          </View>
          <Type style={[l.caption,{marginTop:s.captionInset,marginBottom:s.md}]}>{player.scenario==='No targets'?'No pickups nearby. Your activity still counts.':'Straight-line distance · +3 coins at the checkpoint.'}</Type>
          <View style={{gap:s.sm}}>
            {player.scenario!=='No targets' && <PrimaryButton label="Start checkpoint" onPress={()=>start(true)}/>}
            <SecondaryButton height={s.touch} label="Free roam" onPress={()=>start(false)}/>
          </View>
          {!compact && <View style={[l.between,{flexWrap:'wrap'}]}>
            <Tap label="Route details" onPress={()=>onInfo('details')}>
              <Type style={{color:c.volt,fontWeight:'800',fontSize:s.footer}}>Route details →</Type>
            </Tap>
            <Tap label="Report location" onPress={()=>onInfo('report')}>
              <Type style={{color:c.textMuted,textDecorationLine:'underline',fontSize:s.footer,fontWeight:'700'}}>Report location</Type>
            </Tap>
          </View>}
        </GlassCard>
      </View>
    </ScrollView>
    <FloatingTabs active="Explore" onTab={onTab}/>
  </View>;
}
