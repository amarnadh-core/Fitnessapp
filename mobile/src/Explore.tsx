import {separation} from './tiles';
import {PIN,LOOP} from './session';
import {Profile,level,today} from './player';
import React from 'react';
import {View,ScrollView,StyleSheet,useWindowDimensions} from 'react-native';
import Svg,{Path,Circle} from 'react-native-svg';
import {space as s,layout as l,radius as r,color as c} from './theme';
import {GlassCard,PrimaryButton,SecondaryButton,Pill,Avatar,ExpeditionPath,CoinBadge,Tap,Type} from './controls';
import {RouteMap} from './Map';
import {FloatingTabs,Tab} from './Tabs';

function Expedition({player}:{player:Profile}) {
  const total=player.total||player.goal||7;
  const count=player.total?player.nodes:player.week.filter(day=>day.sessions).length;
  const compact=useWindowDimensions().height<s.compactHeight;
  return <GlassCard style={{paddingHorizontal:s.lg,paddingVertical:s.md,gap:s.md}}>
    <View style={[l.between,{flexWrap:'wrap',gap:s.sm}]}>
      <Type style={[l.label,{letterSpacing:1.1,fontWeight:'900'}]}>{player.total?"Waterfall expedition":"Active days this week"}</Type>
      <Type style={l.caption}><Type style={{fontSize:s.body,fontWeight:'900',color:c.volt}}>{count}</Type> of {total}</Type>
    </View>
    <ExpeditionPath count={Math.round(6*count/total)}/>
    {!compact && <View style={[l.between,{gap:s.lg}]}>
      <View style={l.row}>
        {(player.members.length?player.members.map(m=>m.username[0]):[player.name[0]]).slice(0,3).map((letter,i)=><View key={i} style={{marginLeft:i?s.overlap:0}}>
          <Avatar letter={letter} accent={[c.volt,c.lavender,c.coral][i]}/>
        </View>)}
      </View>
      <Type style={{fontSize:s.footer,color:c.textMuted,flexShrink:1,textAlign:'right'}}>{player.total?player.team:player.goal?'Weekly goal':'This week'}</Type>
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
        <Type style={[l.label,{letterSpacing:.5,color:c.pale}]}>LV {level(player).level} · {level(player).xp}/{100} XP</Type>
      </Pill>
    </View>
  </View>;
}

type ExploreProps = {onPin:(point:import('./Map').Coordinate)=>void;recentre:number;gps:string;position?:import('./Map').Coordinate;player:Profile;start:(target:boolean)=>void;onTab:(tab:Tab)=>void;onInfo:(key:string)=>void};
export function Explore({onPin,recentre,gps,position,start,onTab,onInfo,player}:ExploreProps) {
  const {fontScale,width,height}=useWindowDimensions();
  const compact=height<s.compactHeight;
  const expanded=fontScale>1.1 || width<360;
  return <View style={l.fill}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{flexGrow:1}}>
      <View style={{flexGrow:1,minHeight:s.minHeight,paddingBottom:s.tabSpace}}>
        <View style={{paddingTop:compact?s.xxl:s.top,paddingHorizontal:s.side,gap:expanded?s.lg:s.md}}>
          <Header player={player}/>
          <Expedition player={player}/>
        </View>
        <View style={{flexGrow:1,minHeight:224,marginVertical:s.sm,marginHorizontal:s.lg,
          borderRadius:r.map,overflow:'hidden'}}>
          <RouteMap marker={position} goal={player.target} onPin={onPin} recentre={recentre}/>
          <View pointerEvents="box-none" style={{flexGrow:1,justifyContent:'flex-end',alignItems:'flex-end',
          paddingRight:s.lg,paddingBottom:compact?s.sm:s.lg}}>
          <Tap label="Center on my location" onPress={()=>onInfo('center')}>
            <GlassCard style={[l.center,{height:s.touch,width:s.touch,borderRadius:r.pill,backgroundColor:c.surface2}]}>
              <Svg width={s.tabIcon} height={s.tabIcon} viewBox="0 0 24 24" stroke={c.volt} strokeWidth="1.8" fill="none">
                <Circle cx={12} cy={12} r={3.2}/><Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" strokeLinecap="round"/>
              </Svg>
            </GlassCard>
          </Tap>
          </View>
        </View>
        <GlassCard style={{marginHorizontal:s.lg,marginBottom:compact?s.md:s.lg,borderRadius:r.route,
          paddingHorizontal:s.sheetInset,paddingTop:s.lg,paddingBottom:compact?s.md:s.lg,gap:compact?s.xxs:s.xs}}>
          <Type accessibilityLiveRegion="polite" style={[l.caption,{color:c.volt}]}>{gps}</Type>
          <View style={[l.between,{flexWrap:'wrap'}]}>
            <Tap label="Open route details" onPress={()=>onInfo(player.target?'details':'nearby')}>
              <Type style={[l.title,{fontSize:s.routeTitle,letterSpacing:-.85}]}>{!player.target?'Find checkpoints':player.target.target.name}</Type>
            </Tap>
            <Type style={{fontWeight:'900',fontSize:s.body,color:c.volt}}>{!player.target||player.target.id===LOOP||!position?'':'≈ '+separation(position,player.target.target)+' m'}</Type>
          </View>
          <Type style={[l.caption,{marginTop:s.captionInset,marginBottom:s.md}]}>{!player.target?'Tap the map to drop your own flag, or search nearby.':player.target.id===LOOP?'Move 50 m from your start, then return within 20 m.':player.target.id===PIN?'Tap the map to move the flag. Get within 20 m to reach it.':'Straight-line distance to the checkpoint.'}</Type>
          <View style={[l.between,{flexWrap:'wrap'}]}>
            <Tap label="Search nearby" onPress={()=>onInfo('nearby')}><Type style={[l.caption,{color:c.volt}]}>Search nearby</Type></Tap>
            {!!player.target && <Tap label="Clear checkpoint" onPress={()=>onInfo('clear')}>
              <Type style={l.caption}>Clear checkpoint</Type>
            </Tap>}
          </View>
          <View style={{gap:s.sm}}>
            {!!player.target && <PrimaryButton label="Start checkpoint" onPress={()=>start(true)}/>}
            <SecondaryButton height={s.touch} label="Start walk" onPress={()=>start(false)}/>
          </View>
          {!compact && <View style={[l.between,{flexWrap:'wrap'}]}>
            <Tap label="Route details" onPress={()=>onInfo('details')}>
              <Type style={{color:c.volt,fontWeight:'800',fontSize:s.footer}}>Route details →</Type>
            </Tap>
            {!!player.target && player.target.id!==LOOP && player.target.id!==PIN && <Tap label="Report location" onPress={()=>onInfo('report')}>
              <Type style={{color:c.textMuted,textDecorationLine:'underline',fontSize:s.footer,fontWeight:'700'}}>Report location</Type>
            </Tap>}
          </View>}
        </GlassCard>
      </View>
    </ScrollView>
    <FloatingTabs active="Explore" onTab={onTab}/>
  </View>;
}
