import React,{useState} from 'react';
import {View,Share,Platform} from 'react-native';
import Animated,{useReducedMotion,ZoomIn,FadeOut} from 'react-native-reanimated';
import Svg,{Circle} from 'react-native-svg';
import {Type,Tap,Avatar,Sparkline,PrimaryButton,SecondaryButton,ExpeditionPath,ProgressRing} from './controls';
import {Page,Panel,Label,Note,Field,Link,Heading,ui,Waterfall} from './common';
import {space as s,layout as l,radius as r,color as c,motion} from './theme';
import {Profile,Change,squadNames,today,monday} from './player';
import {example} from './mock';
import {trial} from './Journey';

export type Detail='route'|'report'|'invite'|'manage'|'join'|'privacy'|'goal'|'wardrobe'|'session'|'block'|'reportUser'|'delete'|'states';
export type ScreenProps={player:Profile;change:Change;open:(view:Detail)=>void;back:()=>void;notify:(msg:string)=>void};
const stages=['Trailhead','Pines','Lake','Ridge','Gate','Waterfall'];

export function Squad({player:p,open,change}:ScreenProps) {
  const [name,setName]=useState('');
  const empty=p.group==='solo'||p.scenario==='Empty squad';
  const names=squadNames(p);
  return <Page title="Squad" tabs subtitle={empty?'Your expedition starts here':p.team+' · Week ends Sunday'}>
    <Waterfall/>
    <View style={l.stack}>
      <Label>Waterfall expedition</Label>
      <View style={[l.row,{gap:s.md,flexWrap:'wrap'}]}>
        <ProgressRing count={p.nodes} total={example.target}/>
        <View style={{flex:1,minWidth:s.tabSpace}}>
          <Heading>{p.souvenir?'Waterfall reached':empty?'Ready to begin':p.nodes===example.target-1?'One more session':'Keep moving'}</Heading>
          <Note>{p.souvenir?'Waterfall souvenir unlocked':'A short session counts too.'}</Note>
        </View>
      </View>
      <ExpeditionPath count={p.nodes}/>
      <View style={l.between}>{stages.map(stage=><Type key={stage}
        style={[l.caption,{fontSize:s.tabLabel,textAlign:'center',flex:1}]}>{stage}</Type>)}</View>
    </View>
    {empty?<Panel>
      <Heading>Create a private squad</Heading>
      <Note>Invite up to seven friends. Your weekly target is set when the second member joins.</Note>
      <Field placeholder="Squad name" maxLength={32} value={name} onChangeText={setName}/>
      <PrimaryButton label="Create squad" onPress={()=>change({group:'created',team:name.trim()||'Trail friends',scenario:'Normal'})}/>
      <SecondaryButton label="Join with invite" onPress={()=>open('join')}/>
    </Panel>:<>
      <Heading>This week</Heading>
      <Panel>
        {names.map((name,i)=>{
          const accent=[c.volt,c.lavender,c.coral][i];
          const dots=i===0?p.creditDays.filter(day=>day>=monday()).length:i===1?3:2;
          return <View key={i} style={[l.row,{gap:s.md}]}>
            <Avatar letter={name[0].toUpperCase()} accent={accent}/>
            <Type style={[l.body,{flex:1}]}>{name}</Type>
            <View style={[l.row,{gap:s.xs}]} accessibilityLabel={dots+' days'} accessible>
              {Array.from({length:7},(_,j)=><View key={j} style={{height:s.sm,width:s.sm,borderRadius:r.pill,
                borderColor:j<dots?accent:c.textMuted,borderWidth:s.hair,backgroundColor:j<dots?accent:c.clear}}/>)}
            </View>
          </View>;
        })}
        <Note>Each dot is one day of movement. Everyone can add one contribution a day.</Note>
      </Panel>
      <PrimaryButton label="Invite a friend" onPress={()=>open('invite')}/>
      <SecondaryButton label="Manage squad" onPress={()=>open('manage')}/>
    </>}
  </Page>;
}

function Reaction({name,chosen,onPress}:{name:string;chosen:boolean;onPress:()=>void}) {
  const [burst,setBurst]=useState(false);
  const reduced=useReducedMotion();
  React.useEffect(()=>{
    if(!burst) return;
    const timeout=setTimeout(()=>setBurst(false),motion.pop);
    return ()=>clearTimeout(timeout);
  },[burst]);
  return <Tap label={name} onPress={()=>{onPress();setBurst(!reduced)}} style={[l.action,{minHeight:s.touch,
    backgroundColor:chosen?c.active:c.glassLight,borderColor:chosen?c.volt:c.line}]}>
    <Type style={[l.caption,{color:chosen?c.volt:c.text,fontWeight:'700'}]}>{name}{chosen?' · 1':''}</Type>
    {burst && <Animated.View style={{position:'absolute'}} entering={ZoomIn.duration(motion.pop)} exiting={FadeOut}>
      <Svg width={s.tabSpace} height={s.touch} viewBox="0 0 100 48">
        {[7,24,68,90].map(x=><Circle key={x} cx={x} cy={x%2?7:40} r={3} fill={c.volt}/>)}
      </Svg>
    </Animated.View>}
  </Tap>;
}

export function Activity({player:p,change,open}:ScreenProps) {
  const sample=p.group==='demo' && p.scenario!=='Empty squad';
  const events=p.sessions.filter(v=>v.contributed && sample).map(item=>({
    key:String(item.id),name:p.name+' · '+item.day,summary:'Added one contribution',stat:'1 day toward the expedition'
  }));
  if(sample) {
    if (!p.blocked.includes('Asha')) events.push({key:'lake',name:'Asha · Yesterday',summary:'Reached the lake',stat:'Three days of movement this week'});
    if (!p.blocked.includes('Jonas')) events.push({key:'pines',name:'Jonas · This week',summary:'Passed the pines',stat:'Two days of movement this week'});
  }
  return <Page title="Activity" tabs subtitle="Only squad members can see these moments.">
    {sample && p.souvenir && <Panel><Label>New milestone</Label><Waterfall/><Heading>Waterfall reached</Heading>
      <Note>Waterfall souvenir unlocked for the whole squad.</Note></Panel>}
    {events.map((item,i)=><Panel key={item.key}>
      <View style={[l.row,{gap:s.md}]}>
        <Avatar letter={item.name[0].toUpperCase()} accent={i?c.lavender:c.volt}/>
        <Type style={[l.body,{flex:1}]}>{item.name}</Type>
      </View>
      <Heading>{item.summary}</Heading>
      <Sparkline points={item.key==='lake'?[0,1,2,2,3,3]:[0,0,1,1,2,2]}/>
      <Note>{item.stat}</Note>
      <View style={ui.line}>{['Nice work','Well done'].map(label=>
        <Reaction key={label} name={label} chosen={p.reactions[item.key]===label}
          onPress={()=>change({reactions:{...p.reactions,[item.key]:p.reactions[item.key]===label?'':label}})}/>)}</View>
    </Panel>)}
    {!events.length && <Note>Your squad’s first contribution will appear here.</Note>}
    <Panel><Heading>Move with a friend</Heading>
      <Note>Your route stays private. Your squad sees your contribution.</Note>
      <SecondaryButton label={p.group==='solo'?'Join with invite':'Invite a friend'}
        onPress={()=>open(p.group==='solo'?'join':'invite')}/>
    </Panel>
  </Page>;
}

export function Membership({player:p,change,back,open,notify,view}:ScreenProps & {view:Detail}) {
  const [code,setCode]=useState('');
  const [confirm,ask]=useState(false);
  const [now,updateNow]=useState(Date.now);
  React.useEffect(()=>{
    if(!p.invite || p.expires<=Date.now())return;
    const timeout=setTimeout(()=>updateNow(Date.now()),p.expires-Date.now()+1);
    return ()=>clearTimeout(timeout);
  },[p.expires,p.invite]);
  const valid=p.expires>now && p.invite;
  const sharing=Platform.OS==='web' && typeof window!=='undefined'?window.location.origin+'/?invite='+p.invite:p.invite;
  async function share() {
    if(!valid || p.expires<=Date.now())return notify('Create a fresh invite.');
    try {
      if(Platform.OS==='web' && navigator.clipboard) await navigator.clipboard.writeText(sharing);
      else await Share.share({message:'Move Together · Preview invite '+sharing});
      notify(Platform.OS==='web'?'Invite copied.':'Invite ready.');
    } catch {notify('Select the invite above to copy it.')}
  }
  if(view==='join') return <Page title="Join a squad" back={back}>
    <Panel><Heading>Enter your invite</Heading>
      <Field placeholder="Code or invite link" value={code} onChangeText={setCode}/>
      <Note>Local preview. Use {trial} to try the sample squad.</Note>
    </Panel>
    <PrimaryButton label="Join squad" onPress={()=>{
      const input=code.split('invite=').pop()?.trim().toUpperCase();
      if(input!==trial && (!valid || p.expires<=Date.now() || input!==p.invite)) return notify('Invite is expired or invalid.');
      if(p.blocked.length) return notify('Unblock the sample squad members before joining.');
      change({group:'demo',scenario:'Normal',team:'Trail friends'});back();
    }}/>
  </Page>;
  if(view==='manage') return <Page title="Manage squad" back={back}>
    <Heading>{p.team}</Heading>
    {squadNames(p).map(name=><Type key={name} style={l.body}>{name}</Type>)}
    <SecondaryButton label="Invite settings" onPress={()=>open('invite')}/>
    <Link label="Block a member" onPress={()=>open('block')}/>
    <Link label="Report a member" onPress={()=>open('reportUser')}/>
    {confirm?<Panel><Heading>Leave this squad?</Heading>
      <Note>Your sessions and rewards stay with you. Shared activity will be hidden.</Note>
      <PrimaryButton label="Stay" onPress={()=>ask(false)}/>
      <Link label="Confirm leave" danger onPress={()=>{change({group:'solo',invite:'',expires:0});back()}}/>
    </Panel>:<Link label="Leave squad" danger onPress={()=>ask(true)}/>}
  </Page>;
  return <Page title="Invite a friend" back={back}>
    <Panel><Heading>Members can see</Heading><Type style={l.body}>Your avatar, username and contribution days.</Type>
      <Heading>Members can’t see</Heading><Note>Your route, live position, exact times or private workout log.</Note></Panel>
    {valid?<Panel><Label>Preview invite · 72 hours</Label>
      <Type selectable style={l.body}>{sharing}</Type>
      <Note>Expires {new Date(p.expires).toLocaleString()}. This preview simulates membership locally.</Note>
      <PrimaryButton label="Share invite" onPress={share}/>
      <Link label="Revoke invite" danger onPress={()=>change({expires:0,invite:''})}/>
    </Panel>:<PrimaryButton label="Create invite" onPress={()=>change({
      invite:Math.random().toString(36).slice(2,10).toUpperCase(),expires:Date.now()+72*3600000
    })}/>}
  </Page>;
}
