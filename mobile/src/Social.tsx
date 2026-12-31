import React,{useState} from 'react';
import {View,Share,Platform} from 'react-native';
import Animated,{useReducedMotion,ZoomIn,FadeOut} from 'react-native-reanimated';
import Svg,{Circle} from 'react-native-svg';
import {Type,Tap,Avatar,Sparkline,PrimaryButton,SecondaryButton,ExpeditionPath,ProgressRing} from './controls';
import {Page,Panel,Label,Note,Field,Link,Heading,ui,Waterfall} from './common';
import {space as s,layout as l,radius as r,color as c,motion} from './theme';
import {Profile,Change,Invite,displayName} from './player';

export type Detail='route'|'report'|'invite'|'manage'|'join'|'privacy'|'goal'|'wardrobe'|'session'|'block'|'reportUser'|'delete';
export type ScreenProps={player:Profile;change:Change;open:(view:Detail)=>void;back:()=>void;notify:(msg:string)=>void};

export function Squad({player:p,open,change}:ScreenProps) {
  const [name,setName]=useState('');
  if(p.group==='solo')return <Page tabs title="Squad">
    <Waterfall/>
    <Heading>Start an expedition</Heading>
    <Field placeholder="Squad name" value={name} maxLength={60} onChangeText={setName}/>
    <PrimaryButton label="Create squad" onPress={()=>change({path:'squad',method:'POST',body:{name:name.trim()}})}/>
    <SecondaryButton label="Join with invite" onPress={()=>open('join')}/>
  </Page>;
  return <Page tabs title={p.team}>
    <Panel><Label>Weekly expedition</Label>
      <Heading>{p.total?p.nodes+' of '+p.total+' contributions':'Waiting for the weekly goal'}</Heading>
      {p.total>0 && <ExpeditionPath count={Math.round(6*p.nodes/p.total)}/>}
      <Note>Only active days are shared. Your routes and session details stay private.</Note>
    </Panel>
    {p.members.map(m=><Panel key={m.username}>
      <Heading>{m.username}</Heading><Note>{m.days.length} active days</Note>
    </Panel>)}
    <PrimaryButton label="Invite friends" onPress={()=>open('invite')}/>
    <Link label="Manage squad" onPress={()=>open('manage')}/>
  </Page>
}

export function Activity({player:p,change,open}:ScreenProps) {
  const week=p.week.reduce((totals,day)=>({
    sessions:totals.sessions+day.sessions,
    millis:totals.millis+day.activeMillis,
    metres:totals.metres+day.metres
  }),{sessions:0,millis:0,metres:0});
  return <Page tabs title="Activity">
    {week.sessions>0 && <Panel>
      <Label>Private · This week</Label>
      <Heading>{week.sessions} {week.sessions===1?'session':'sessions'}</Heading>
      <Note>{Math.floor(week.millis/60000)} active minutes · {(week.metres/1000).toFixed(2)} km</Note>
    </Panel>}
    {!p.moments.length && <Note>Squad contributions will appear here.</Note>}
    {p.group==='solo' && <SecondaryButton label="Join with invite" onPress={()=>open('join')}/>}
    {p.milestone && <Heading>Waterfall reached · {p.milestone}</Heading>}
    {p.moments.map(m=><Panel key={m.id}>
      <Label>{m.day}</Label><Heading>{m.username} contributed</Heading>
      {['NICE_WORK','WELL_DONE','CHEERS'].map(kind=>
        <Link key={kind} label={(m.mine===kind?'✓ ':'')+displayName(kind)+' · '+(m.counts[kind]||0)}
          onPress={()=>change({method:m.mine===kind?'DELETE':'PUT',path:'squad/activity/'+m.id+'/reaction',
            body:m.mine===kind?undefined:{kind}})}/>)}
    </Panel>)}
  </Page>
}

export function Membership({player:p,change,back,currentInvite,view}:ScreenProps & {view:Detail;currentInvite?:Invite}) {
  const [token,setToken]=useState(()=>Platform.OS==='web' && typeof window!=='undefined'?
    new URLSearchParams(window.location.hash.slice(1)).get('invite')??'':'');
  const [confirm,setConfirm]=useState(false);
  if(view==='join')return <Page title="Join squad" back={back}>
    <Field placeholder="Invite code" value={token} autoCapitalize="none" onChangeText={setToken}/>
    <PrimaryButton label="Join squad" onPress={()=>change({path:'squad/join',method:'POST',body:{token:token.trim()},after:()=>{
      if(Platform.OS==='web' && window.location.hash.startsWith('#invite=')){
        window.history.replaceState(null,'',window.location.pathname);
      }
      back();
    }})}/>
  </Page>;
  if(view==='manage')return <Page title={p.team} back={back}>
    <Note>Leaving removes access to this squad’s feed.</Note>
    <Link danger label={confirm?'Confirm leave':'Leave squad'} onPress={()=>confirm?
      change({path:'squad/membership',method:'DELETE',after:back}):setConfirm(true)}/>
  </Page>;
  return <Page title="Invite friends" back={back}>
    <PrimaryButton label="Create invite" onPress={()=>change({path:'squad/invites',method:'POST'})}/>
    {p.invites.map(i=>{
      const code=i.id===currentInvite?.id?currentInvite.token:null;
      return <Panel key={i.id}>
        <Note>Expires {new Date(i.expiresAt).toLocaleString()}</Note>
        {code && <>
          <Type selectable style={l.body}>{code}</Type>
          <SecondaryButton label="Share invite" onPress={()=>void Share.share({message:Platform.OS==='web'?
            window.location.origin+'/mobile#invite='+encodeURIComponent(code):code})}/>
        </>}
        <Link label="Revoke invite" danger onPress={()=>change({path:'squad/invites/'+i.id,method:'DELETE'})}/>
      </Panel>
    })}
  </Page>
}
