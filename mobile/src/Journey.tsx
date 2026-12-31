import React,{useState} from 'react';
import {View,ScrollView,Share,Platform} from 'react-native';
import Animated,{FadeInDown,useReducedMotion,ZoomIn,FadeOut} from 'react-native-reanimated';
import Svg,{Path,Circle} from 'react-native-svg';
import {color as c,space as s,layout as l,radius as r,motion} from './theme';
import {Type,Tap,PrimaryButton,SecondaryButton,Chip,ExpeditionPath,ProgressRing,
  Sheet,Sparkline,CoinBadge,StatBlock} from './controls';
import {Label,Page,Panel,Heading,Field,Picker,Note,Link,Waterfall,ui} from './common';
import {RouteMap} from './Map';
import {PIN,LOOP} from './session';
import {Profile,Trip,Entry,Mode,Target,timer,level,today,Change} from './player';

export function Welcome({enter}:{enter:(name:string,goal:number,invite:string)=>void}) {
  const [step,next]=useState(false);
  const [name,setName]=useState('');
  const [days,pick]=useState(0);
  const [joining,join]=useState(Platform.OS==='web' && typeof window!=='undefined' && new URLSearchParams(window.location.hash.slice(1)).has('invite'));
  const [code,setCode]=useState(()=>Platform.OS==='web' && typeof window!=='undefined'?new URLSearchParams(window.location.hash.slice(1)).get('invite')??'':'');
  const [error,setError]=useState('');
  function begin(join:boolean) {
    if(join && !code.trim())return setError('Enter your squad invite code.');
    enter(name.trim(),days,join?code.trim():'');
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

      <Note>Join a squad of two or more to contribute an active day to the weekly expedition.</Note>
    </Panel>
    <Note>Explore uses your location. Outdoor sessions can keep tracking on a locked screen until you pause or finish.</Note>
    {!!error && <Type accessibilityRole="alert" style={ui.danger}>{error}</Type>}
    {joining && <View style={l.stack}>
      <Field placeholder="Invite code" value={code} onChangeText={setCode}/>

    </View>}
    <View style={l.stack}>
      <PrimaryButton label={joining?'Join squad':'Continue solo'} onPress={()=>begin(joining)}/>
      <SecondaryButton label={joining?'Continue solo':'Join with invite'} onPress={()=>{
        if(joining) begin(false); else join(true);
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
  const [target,aim]=useState(!!profile.target);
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
          !profile.target?<Note>No pickups nearby. Your activity still counts.</Note>:
          <View style={[l.row,{gap:s.sm}]}>
            <View style={{flex:1}}><Chip label={profile.target.target.name} selected={target} onPress={()=>aim(true)}/></View>
            <View style={{flex:1}}><Chip label="Free roam" selected={!target} onPress={()=>aim(false)}/></View>
          </View>}
        <PrimaryButton label={'Start '+mode} onPress={()=>start({mode,target:target&&mode!=='Indoor',
          place:mode==='Indoor'?place:undefined})}/>
        <View style={{borderTopWidth:s.hair,borderColor:c.line,paddingTop:s.lg}}>
          <Heading>Taking it easy?</Heading>
          <Link label="Free walk" onPress={()=>start({mode:'Walk',short:true,target:false})}/>
          <Link label="Short indoor session" onPress={()=>start({mode:'Indoor',target:false,short:true,place:'Home'})}/>
          <Link label={profile.rest===today()?'Resting today':'Rest today'} onPress={()=>{
            change({method:'PUT',path:'me/rest',after:close});
          }}/>
          <Note>Rest today. Your progress stays exactly where it is.</Note>
        </View>
        <SecondaryButton label="Close" onPress={close}/>
      </ScrollView>
    </Sheet>
  </View>;
}
export function Route({start,report,back,goal,locate}:{start:(trip:Trip)=>void;report:()=>void;back:()=>void;goal?:Target;locate:()=>void}) {
  return <Page title={goal?.target.name||'Free roam'} back={back}>
    {goal && <Panel>
      {goal.id===LOOP?<Label>Personal checkpoint</Label>:<Label>{Math.round(goal.straightLineMetres)} m away</Label>}
      {goal.id===LOOP?<Note>The first good GPS fix sets your start. Go 50 m away, then return within 20 m. This loop counts toward your activity without a location bonus.</Note>:goal.id===PIN?<Note>Get within 20 m of your flag to complete this personal checkpoint. No location bonus.</Note>:<Note>{[goal.target.surface,goal.target.access,goal.target.lighting].filter(Boolean).join(' · ')}</Note>}
      <PrimaryButton label="Start checkpoint" onPress={()=>start({mode:'Walk',target:true})}/>
      {goal.id!==LOOP && goal.id!==PIN && <Link label="Report location" onPress={report}/>}
    </Panel>}
    <SecondaryButton label="Find nearby checkpoints" onPress={locate}/>
    <PrimaryButton label="Start walk" onPress={()=>start({mode:'Walk',target:false})}/>
  </Page>;
}

export function Results({player:p,item,done,view}:{player:Profile;item:Entry;done:()=>void;view:()=>void}) {
  const [show,burst]=useState(true);
  React.useEffect(()=>{const h=setTimeout(()=>burst(false),900);return ()=>clearTimeout(h)},[]);
  const action={Walk:'walk',Run:'run',Ride:'ride',Indoor:'indoor session'}[item.mode];
  const status=level(p);
  return <Page>
    <Label>Session saved · {item.mode}</Label>
    <Type style={[l.display,{fontSize:s.top,letterSpacing:-1.4}]}>{item.unlocked?'Waterfall reached':'Session complete'}</Type>
    {item.unlocked && <Tap label="Skip celebration" onPress={()=>burst(false)}>
      <Waterfall/>{show && <Waterfall/>}
    </Tap>}
    <Panel>
      <View style={[l.row,{gap:s.lg,flexWrap:'wrap'}]}>
        {p.total>0 && <ProgressRing count={p.nodes} total={p.total}/>}
        <View style={{flex:1,minWidth:s.leadWidth}}>
          <Heading>{item.contributed?'Your '+action+' added 1 contribution for everyone':
            item.xp?'A day of movement recorded':'Another session logged'}</Heading>
          <Note>{item.skipped?'Checkpoint skipped — still counted.':item.target?'Checkpoint reached.':'Every session counts.'}</Note>
        </View>
      </View>
      {item.unlocked && <View style={l.stack}><Label>Souvenir unlocked</Label><Heading>Waterfall</Heading></View>}
    </Panel>
    <View style={[l.row,{flexWrap:'wrap',gap:s.lg}]}>
      <View style={ui.grid}><Note>Duration</Note><Type style={ui.number}>{timer(item.seconds)}</Type></View>
      {item.mode!=='Indoor'&&<View style={ui.grid}><Note>Distance</Note><Type style={ui.number}>{item.distance.toFixed(2)} km</Type></View>}
      <View style={ui.grid}><Note>+{item.coins} {item.coins===1?'coin':'coins'}</Note><CoinBadge count={p.balance}/></View>
      <View style={ui.grid}><Note>Level {status.level}</Note><Type style={[ui.number,ui.accent]}>+{item.xp} XP</Type></View>
    </View>
    <View style={ui.progress}><View style={{height:s.sm,width:(status.xp/100*100)+'%' as `${number}%`,backgroundColor:c.volt}}/></View>
    {p.coinsToday>=30&&<Note>Daily coin limit reached. Keep recording as usual.</Note>}

    <PrimaryButton label={p.group==='member'?'View expedition':'View squad'} onPress={view}/>
    <SecondaryButton label="Done" onPress={done}/>
  </Page>;
}
