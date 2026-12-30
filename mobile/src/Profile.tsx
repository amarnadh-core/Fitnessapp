import React,{useState} from 'react';
import {View,Switch} from 'react-native';
import {Page,Panel,Field,Label,Note,Heading,Link,Portrait,Picker,ui} from './common';
import {Type,PrimaryButton,SecondaryButton,Chip,Tap,CoinBadge} from './controls';
import {space as s,layout as l,color as c,radius as r} from './theme';
import {example,metrics} from './mock';
import {Entry,Profile,level,wardrobe,today,nextMonday,monday,Scenario} from './player';
import {ScreenProps,Detail} from './Social';

function Identity({player:p}:ScreenProps) {
  const stats=level(p);
  return <View style={ui.content}>
    <View style={[l.row,{gap:s.lg}]}>
      <Portrait profile={p}/>
      <View style={{flex:1,gap:s.sm}}>
        <Type style={ui.number}>{p.name}</Type>
        <View style={ui.line}>
          <CoinBadge count={p.balance}/>
          <Label>Level {stats.level}</Label>
        </View>
      </View>
    </View>
    <View style={l.stack}>
      <View style={l.between}><Type style={l.caption}>Level {stats.level}</Type>
        <Type style={l.caption}>{stats.xp} / {example.nextLevel} XP</Type></View>
      <View style={ui.progress}><View style={{height:s.sm,width:(100*stats.xp/example.nextLevel)+'%' as `${number}%`,
        backgroundColor:c.volt}}/></View>
    </View>
  </View>;
}

function Rhythm({player:p,open}:ScreenProps) {
  const start=monday();
  const counts=Array.from({length:7},(_,i)=>{
    const day=new Date(start+'T00:00:00Z');
    day.setUTCDate(day.getUTCDate()+i);
    const date=day.toISOString().slice(0,10);
    return p.sessions.filter(session=>session.day===date).reduce((total,item)=>total+item.seconds,0);
  });
  const high=Math.max(1,...counts);
  const days=counts.filter(num=>num>0).length;
  const names=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  return <Panel>
    <Heading>Weekly rhythm</Heading>
    <View style={[l.row,{alignItems:'flex-end',gap:s.sm}]}>
      {counts.map((n,i)=><View key={i} accessible accessibilityLabel={names[i]+' '+n+' seconds'}
        style={{flex:1,alignItems:'center',gap:s.sm}}>
        <View style={{height:s.stat,justifyContent:'flex-end',width:'84%',borderRadius:r.small,backgroundColor:c.glassLight}}>
          <View style={{height:Math.max(s.xs,n/high*s.stat),backgroundColor:n?c.volt:c.line,borderRadius:r.small}}/>
        </View>
        <Type style={[l.caption,{fontSize:s.chipText}]}>{names[i]}</Type>
      </View>)}
    </View>
    <Type style={l.body}>{days===2?'You moved on two days this week.':days?'You moved on '+days+(days===1?' day':' days')+' this week.':'Start when you’re ready.'}</Type>
    <Note>{p.goal?'Goal: '+p.goal+' days a week':'No weekly goal'}{p.changeOn?' · Next week: '+(p.nextGoal||'skipped'):''}</Note>
    <Link label="Edit weekly goal" onPress={()=>open('goal')}/>
  </Panel>;
}

export function You(props:ScreenProps & {select:(item:Entry)=>void}) {
  const {player:p,open,select}=props;
  return <Page title="You" tabs>
    <Identity {...props}/>
    <SecondaryButton label="Wardrobe" onPress={()=>open('wardrobe')}/>
    <Rhythm {...props}/>
    <View style={l.stack}>
      <Heading>Achievements</Heading>
      <View style={ui.line}>{['Trailhead','First pickup',p.souvenir?'Waterfall':''].filter(Boolean).map(label=>
        <View key={label} style={[l.badge,{minHeight:s.badge}]}>
          <Type style={[l.caption,{color:c.gold}]}>{label}</Type>
        </View>)}</View>
    </View>
    <View style={l.stack}>
      <Heading>Recent sessions</Heading>
      {!p.sessions.length&&<Note>Your first recording will appear here.</Note>}
      {p.sessions.map(item=><Tap key={item.id} label={'View '+item.mode+' session '+item.day}
        onPress={()=>select(item)} style={[l.between,{paddingVertical:s.md,borderBottomWidth:s.hair,borderColor:c.line}]}>
        <View style={{flex:1}}><Type style={l.body}>{item.mode} · {metrics(item.seconds).timer}</Type>
          <Note>{item.day} · {item.pending?'Pending':item.mode==='Indoor'?item.place:item.distance.toFixed(2)+' km'}</Note>
        </View><Type style={ui.accent}>Details →</Type>
      </Tap>)}
    </View>
    <SecondaryButton label="Privacy" onPress={()=>open('privacy')}/>
    <Link label="Preview states" onPress={()=>open('states')}/>
    <Note>Local preview · Simulated GPS and squad activity. Your profile stays on this device.</Note>
  </Page>;
}

function Wardrobe(props:ScreenProps) {
  const {player:p,change,back,notify}=props;
  return <Page title="Wardrobe" back={back}>
    <Identity {...props}/>
    <View style={[l.row,{gap:s.md,flexWrap:'wrap',alignItems:'stretch'}]}>
      {wardrobe.map(item=>{
        const owned=p.owned.includes(item.name);
        const worn=p.equipped===item.name;
        const label=worn?'Remove':owned?'Equip':'Buy · '+item.price+' coins';
        return <View key={item.name} style={ui.grid}>
          <Panel>
            <View style={l.center}><Portrait profile={{...p,equipped:item.name}}/></View>
            <Type style={[l.body,ui.center]}>{item.name}</Type>
            <Type style={[l.caption,ui.center,worn&&ui.accent]}>{worn?'Equipped':owned?'Owned':item.price+' coins'}</Type>
            <Tap label={label+' '+item.name} style={[l.action,{backgroundColor:worn?c.glassLight:c.active}]} onPress={()=>{
              if(!owned && p.balance<item.price) return notify('You need '+(item.price-p.balance)+' more coins.');
              change({balance:p.balance-(owned?0:item.price),owned:owned?p.owned:[...p.owned,item.name],equipped:worn?'':item.name});
              notify(worn?'Removed.':item.name+' equipped.');
            }}><Type style={[l.caption,ui.center,ui.accent]}>{label}</Type></Tap>
          </Panel>
        </View>;
      })}
    </View>
  </Page>;
}

function SessionDetail({item,player:p,change,back}:{item:Entry}&ScreenProps) {
  const [confirm,ask]=useState(false);
  return <Page title={item.mode+' session'} back={back} subtitle={item.day+' · Private'}>
    <Type style={l.title}>{metrics(item.seconds).timer}</Type>
    <Panel>
      {item.mode==='Indoor'?<Heading>{item.place}</Heading>:<Heading>{item.distance.toFixed(2)} km</Heading>}
      <Type style={l.body}>+{item.coins} {item.coins===1?'coin':'coins'} · +{item.xp} XP</Type>
      <Note>{item.pending?'Waiting to reconnect.':item.contributed?'One shared contribution.':'Saved privately.'}</Note>
      <Note>Your route stays private. Your squad sees the contribution.</Note>
    </Panel>
    {confirm?<Panel><Heading>Delete this activity?</Heading>
      <Note>The entry disappears from your history. Your earned rewards stay.</Note>
      <PrimaryButton label="Keep activity" onPress={()=>ask(false)}/>
      <Link label="Confirm delete activity" danger onPress={()=>{
        change({sessions:p.sessions.filter(e=>e.id!==item.id)});back();
      }}/></Panel>:<Link danger label="Delete activity" onPress={()=>ask(true)}/>}
  </Page>;
}
export function Settings(props:ScreenProps & {view:Detail;remove:()=>void;selected?:Entry}) {
  const {view,player:p,open,change,notify,back,remove,selected}=props;
  const [days,setDays]=useState(p.nextGoal??p.goal);
  const [reason,setReason]=useState('');
  const [person,setPerson]=useState('Asha');
  if(view==='wardrobe') return <Wardrobe {...props}/>;
  if(view==='session' && selected) return <SessionDetail {...props} item={selected}/>;
  if(view==='goal')return <Page title="Weekly goal" back={back}>
    <Panel>
      <Heading>{days?days+' days a week':'No goal selected'}</Heading>
      <Picker value={days} onChange={setDays}/>
      <Note>Changes start next Monday, {nextMonday()}. This week’s progress stays yours.</Note>
    </Panel>
    <PrimaryButton label="Save goal" onPress={()=>{change({nextGoal:days,changeOn:nextMonday()});back()}}/>
    <SecondaryButton label="Skip next week’s goal" onPress={()=>{change({nextGoal:0,changeOn:nextMonday()});back()}}/>
  </Page>;
  if(view==='states')return <Page title="Preview states" back={back}>
    <Note>Choose a sample condition, then return to Explore. Offline sessions stay on this device until you switch back to Normal.</Note>
    {(['Normal','Checkpoint reached','Weak GPS','Offline finish','Empty squad','No targets'] as Scenario[]).map(name=>
      <Chip key={name} label={name} selected={p.scenario===name} onPress={()=>{change({scenario:name});notify(name+' selected')}}/>)}
    <SecondaryButton label="Back to Explore" onPress={back}/>
  </Page>;
  if(view==='delete') return <Page title="Delete account?" back={back}>
    <Note>This permanently clears the username, sessions, squad preview and rewards on this device.</Note>
    <Field placeholder="Type your username to confirm" value={reason} onChangeText={setReason}/>
    <PrimaryButton label="Keep account" onPress={back}/>
    <Link danger label="Delete account permanently" onPress={()=>{
      if(reason.trim()!==p.name) return notify('Enter your exact username.');
      remove();
    }}/>
  </Page>;
  if(view==='block')return <Page title="Block members" back={back}>
    <Note>Blocked members disappear from your activity and squad preview.</Note>
    {['Asha','Jonas'].map(name=>{
      const blocked=p.blocked.includes(name);
      return <Panel key={name}><Heading>{name}</Heading>
        <SecondaryButton label={blocked?'Unblock':'Block'} onPress={()=>change({
          blocked:blocked?p.blocked.filter(item=>item!==name):[...p.blocked,name]})}/>
      </Panel>;
    })}
  </Page>;
  if(view==='report'||view==='reportUser')return <Page title={view==='report'?'Report location':'Report member'} back={back}>
    {view==='reportUser'?<View style={ui.line}>{['Asha','Jonas'].map(n=>
      <Chip key={n} label={n} selected={person===n} onPress={()=>setPerson(n)}/>)}</View>:<Heading>{example.checkpoint}</Heading>}
    <Field placeholder="What should we check?" value={reason} onChangeText={setReason} multiline maxLength={500}/>
    <Note>Reports in this preview are saved only on this device.</Note>
    <PrimaryButton label="Save report" onPress={()=>{
      if(!reason.trim()) return notify('Add a reason first.');
      change({reports:[...p.reports,(view==='report'?example.checkpoint:person)+': '+reason.trim()]});
      back();notify('Report saved locally.');
    }}/>
  </Page>;
  return <Page title="Privacy" back={back}>
    <Panel><Label>Only you</Label><Heading>Routes are private</Heading>
      <Note>Your route stays private. Your squad sees the contribution.</Note>
      <Note>The service removes raw GPS after 30 days. This preview records no location data.</Note></Panel>
    <View style={l.between}>
      <Type style={[l.body,{flex:1}]}>Notifications</Type>
      <Switch accessibilityLabel="Notifications" value={p.notifications}
        trackColor={{true:c.volt,false:c.line}} thumbColor={c.text}
        onValueChange={notifications=>change({notifications})}/>
    </View>
    <Note>{p.notifications?'Reminders enabled in this preview.':'Off by default. No session reminders.'}</Note>
    <Link label="Block a member" onPress={()=>open('block')}/>
    <Link label="Report a member" onPress={()=>open('reportUser')}/>
    <Link label="Delete account" danger onPress={()=>open('delete')}/>
  </Page>;
}
