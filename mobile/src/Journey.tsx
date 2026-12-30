import React,{useState} from 'react';
import {View,ScrollView,Share,Platform} from 'react-native';
import Animated,{FadeInDown,useReducedMotion,ZoomIn,FadeOut} from 'react-native-reanimated';
import Svg,{Path,Circle} from 'react-native-svg';
import {color as c,space as s,layout as l,radius as r,motion} from './theme';
import {Type,Tap,PrimaryButton,SecondaryButton,Chip,ExpeditionPath,ProgressRing,
  Sheet,Sparkline,CoinBadge,StatBlock} from './controls';
import {Label,Page,Panel,Heading,Field,Picker,Note,Link,Waterfall,ui} from './common';
import {example,metrics} from './mock';
import {RouteMap} from './Map';
import {Profile,Trip,Entry,Mode,Group,level,today,Change} from './player';

export const trial='TRAIL72';
export function Welcome({enter}:{enter:(name:string,goal:number,group:Group)=>void}) {
  const [step,next]=useState(false);
  const [name,setName]=useState('');
  const [days,pick]=useState(0);
  const [joining,join]=useState(Platform.OS==='web' && typeof window!=='undefined' && new URLSearchParams(window.location.search).has('invite'));
  const [code,setCode]=useState(()=>Platform.OS==='web' && typeof window!=='undefined'?new URLSearchParams(window.location.search).get('invite')??'':'');
  const [error,setError]=useState('');
  function begin(group:Group) {
    if(group==='demo' && code.trim().toUpperCase()!==trial) return setError('Try the sample code '+trial+'.');
    enter(name.trim(),days,group);
  }
  function advance() {
    if(!/^[A-Za-z0-9_]{3,32}$/.test(name.trim())) return setError('Use 3–32 letters, numbers or underscores.');
    setError('');
    next(true);
  }
  if(!step) return <Page>
    <Label>Welcome</Label>
    <Type style={ui.heading}>Move{'\n'}<Type style={ui.accent}>Together</Type></Type>
    <Waterfall/>
    <View style={l.stack}>
      <Heading>Choose a username</Heading>
      <Field placeholder="Username" value={name} maxLength={32} returnKeyType="done" onSubmitEditing={advance}
        onChangeText={value=>{setName(value);setError('')}}/>
      <Note>3–32 letters, numbers or underscores. Saved on this device.</Note>
    </View>
    {!!error && <Type accessibilityRole="alert" style={ui.danger}>{error}</Type>}
    <PrimaryButton label="Continue" onPress={advance}/>
  </Page>;
  return <Page key="goal" back={()=>{next(false);setError('')}}>
    <Label>Welcome, {name.trim()}</Label>
    <View style={l.stack}>
      <Heading>Weekly goal</Heading>
      <Note>{days?days+' days a week · Change it anytime.':'Optional. Skip this step by leaving the days blank.'}</Note>
      <Picker value={days} onChange={pick}/>
    </View>
    <Panel>
      <Label>Waterfall expedition</Label>
      <ExpeditionPath count={example.expedition}/>
      <Note>Take a short walk or train indoors. Each active day moves your squad forward.</Note>
    </Panel>
    <Note>Location is only requested when you start outdoors. This preview uses a sample route.</Note>
    {!!error && <Type accessibilityRole="alert" style={ui.danger}>{error}</Type>}
    {joining && <View style={l.stack}>
      <Field placeholder="Invite code" value={code} onChangeText={setCode}/>
      <Note>Preview the sample squad with {trial}.</Note>
    </View>}
    <View style={l.stack}>
      <PrimaryButton label={joining?'Join squad':'Continue solo'} onPress={()=>begin(joining?'demo':'solo')}/>
      <SecondaryButton label={joining?'Continue solo':'Join with invite'} onPress={()=>{
        if(joining) begin('solo'); else join(true);
      }}/>
    </View>
  </Page>;
}

const activities:Record<Mode,string>={
  Walk:'M14 6l-3 7 5 3 1 6 M4 12l3-4 5-2 4 5 5 1 M10 14l-2 5-5 2',
  Run:'M3 9l6-3 6 3 3 4 4-3 M13 9l-4 6 7 2 3 5 M9 15l-4 3H2',
  Ride:'M2 17a4 4 0 1 0 8 0 4 4 0 1 0-8 0 M14 17a4 4 0 1 0 8 0 4 4 0 1 0-8 0 M6 17l4-8h5l-4 8H6 M18 17L14 5h-3 M8 6h3',
  Indoor:'M3 7v10M7 5v14M17 5v14M21 7v10M7 12h10'
};
export function Play({start,close,profile,change}:{start:(t:Trip)=>void;close:()=>void;profile:Profile;change:Change}) {
  const [mode,choose]=useState<Mode>('Walk');
  const [place,setPlace]=useState('Gym');
  const [target,aim]=useState(profile.scenario!=='No targets');
  const reduced=useReducedMotion();
  return <View style={ui.overlay}>
    <Tap label="Close play" style={{flex:1}} onPress={close}><View/></Tap>
    <Sheet>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ui.content}>
        <Heading>What feels good?</Heading>
        <View style={[l.row,{gap:s.sm,flexWrap:'wrap'}]}>
          {(Object.keys(activities) as Mode[]).map((name,i)=>{
            const selected=mode===name;
            const ink=selected?c.volt:c.text;
            return <Animated.View key={name} entering={reduced?undefined:FadeInDown.delay(i*40).duration(motion.change)}
              style={{flex:1,minWidth:s.button}}>
              <Tap label={name} onPress={()=>choose(name)} style={[l.center,{borderWidth:s.hair,
                borderColor:selected?c.volt:c.line,borderRadius:r.small,backgroundColor:selected?c.active:c.glassLight,
                minHeight:s.stat,gap:s.sm}]}>
                <Svg width={s.xl} height={s.xl} viewBox="0 0 24 24">
                  {(name==='Walk'||name==='Run')&&<Circle cx={15} cy={3} r={2} fill={ink}/>}
                  <Path d={activities[name]} stroke={ink} fill="none" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round"/>
                </Svg>
                <Type style={[l.label,{letterSpacing:0,color:ink}]}>{name}</Type>
              </Tap>
            </Animated.View>;
          })}
        </View>
        {mode==='Indoor'?<View style={ui.line}>{['Gym','Home','Other'].map(v=>
          <Chip key={v} label={v} selected={place===v} onPress={()=>setPlace(v)}/>)}</View> :
          profile.scenario==='No targets'?<Note>No pickups nearby. Your activity still counts.</Note>:
          <View style={[l.row,{gap:s.sm}]}>
            <View style={{flex:1}}><Chip label="Park Gate" selected={target} onPress={()=>aim(true)}/></View>
            <View style={{flex:1}}><Chip label="Free roam" selected={!target} onPress={()=>aim(false)}/></View>
          </View>}
        <PrimaryButton label={'Start '+mode} onPress={()=>start({mode,target:target&&mode!=='Indoor',
          place:mode==='Indoor'?place:undefined})}/>
        <View style={{borderTopWidth:s.hair,borderColor:c.line,paddingTop:s.lg}}>
          <Heading>Taking it easy?</Heading>
          <Link label="3-minute walk" onPress={()=>start({mode:'Walk',short:true,target:false})}/>
          {profile.scenario!=='No targets' && <Link label="One nearby coin" onPress={()=>start({mode:'Walk',target:false,short:true})}/>}
          <Link label="Short indoor session" onPress={()=>start({mode:'Indoor',target:false,short:true,place:'Home'})}/>
          <Link label={profile.rest===today()?'Resting today':'Rest today'} onPress={()=>{
            change({rest:today()});close();
          }}/>
          <Note>Rest today. Your progress stays exactly where it is.</Note>
        </View>
        <SecondaryButton label="Close" onPress={close}/>
      </ScrollView>
    </Sheet>
  </View>;
}
export function Route({start,report,back,empty}:{start:(trip:Trip)=>void;report:()=>void;back:()=>void;empty:boolean}) {
  return <Page title={empty?'Free roam':example.checkpoint+' loop'} back={back}>
    <View style={ui.art}><RouteMap target={!empty}/></View>
    {empty ? <Note>No pickups nearby. Your activity still counts.</Note> : <>
      <View style={l.stack}>
        <Label>≈ {example.distance} m · straight-line distance</Label>
        <Note>This is a checkpoint, not turn-by-turn navigation.</Note>
      </View>
      <Panel>
        <Heading>Before you start</Heading>
        <Type style={l.body}>Paved path · Step-free entrance</Type>
        <Note>Sample route. Limited lighting beyond the gate. Check conditions on arrival.</Note>
        <Type style={[l.body,{color:c.gold}]}>+3 coins at the checkpoint</Type>
      </Panel>
      <PrimaryButton label="Start checkpoint" onPress={()=>start({mode:'Walk',target:true})}/>
    </>}
    <SecondaryButton label="Free roam instead" onPress={()=>start({mode:'Walk',target:false})}/>
    <Link label="Report location" onPress={report}/>
  </Page>;
}

function Burst() {
  const reduced=useReducedMotion();
  if(reduced) return null;
  return <Animated.View pointerEvents="none" style={[ui.art,{position:'absolute',width:'100%',
    backgroundColor:c.clear}]} entering={ZoomIn.duration(motion.pop)} exiting={FadeOut}>
    <Svg width="100%" height="100%" viewBox="0 0 330 142">
      {[25,57,90,127,217,250,288,315].map((x,i)=>
        <Circle key={x} cx={x} cy={15+(i*23)%96} r={3} fill={c.volt}/>)}
    </Svg>
  </Animated.View>;
}
export function Results({player:p,item,done,view,reconnect}:{player:Profile;item:Entry;reconnect:()=>void;done:()=>void;view:()=>void}) {
  const [show,burst]=useState(true);
  React.useEffect(()=>{const h=setTimeout(()=>burst(false),900);return ()=>clearTimeout(h)},[]);
  const action={Walk:'walk',Run:'run',Ride:'ride',Indoor:'indoor session'}[item.mode];
  const status=level(p);
  return <Page>
    <Label>Session saved · {item.mode}</Label>
    <Type style={[l.display,{fontSize:s.top,letterSpacing:-1.4}]}>{item.unlocked?'Waterfall reached':'Session complete'}</Type>
    {item.unlocked && <Tap label="Skip celebration" onPress={()=>burst(false)}>
      <Waterfall/>{show && <Burst/>}
    </Tap>}
    {item.pending?<Panel><Type accessibilityRole="alert" style={l.body}>Saved on this phone. Rewards will update when you reconnect.</Type>
      <SecondaryButton label="Simulate reconnect" onPress={reconnect}/></Panel>:
    <Panel>
      <View style={[l.row,{gap:s.lg,flexWrap:'wrap'}]}>
        {p.group==='demo' && <ProgressRing count={p.nodes} total={example.target}/>}
        <View style={{flex:1,minWidth:s.leadWidth}}>
          <Heading>{item.contributed?'Your '+action+' added 1 contribution for everyone':
            item.xp?'A day of movement recorded':'Another session logged'}</Heading>
          <Note>{item.skipped?'Checkpoint skipped — still counted.':item.target?'Checkpoint reached.':'Every session counts.'}</Note>
        </View>
      </View>
      {item.unlocked && <View style={l.stack}><Label>Souvenir unlocked</Label><Heading>Waterfall · Week 1</Heading></View>}
    </Panel>}
    <View style={[l.row,{flexWrap:'wrap',gap:s.lg}]}>
      <View style={ui.grid}><Note>Duration</Note><Type style={ui.number}>{metrics(item.seconds).timer}</Type></View>
      {item.mode!=='Indoor'&&<View style={ui.grid}><Note>Distance</Note><Type style={ui.number}>{item.distance.toFixed(2)} km</Type></View>}
      <View style={ui.grid}><Note>+{item.coins} {item.coins===1?'coin':'coins'}</Note><CoinBadge count={p.balance}/></View>
      <View style={ui.grid}><Note>Level {status.level}</Note><Type style={[ui.number,ui.accent]}>+{item.xp} XP</Type></View>
    </View>
    <View style={ui.progress}><View style={{height:s.sm,width:(status.xp/example.nextLevel*100)+'%' as `${number}%`,backgroundColor:c.volt}}/></View>
    {p.earned[item.day]>=30&&<Note>Daily coin limit reached. Keep recording as usual.</Note>}
    {item.mode!=='Indoor'&&<Panel><Label>Elevation · sample route</Label>
      <Sparkline points={[4,7,5,10,8,6,8,9,6,11,7,8]}/></Panel>}
    <PrimaryButton label={p.group==='demo'?'View expedition':'View squad'} onPress={view}/>
    <SecondaryButton label="Done" onPress={done}/>
  </Page>;
}
