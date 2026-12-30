import React,{PropsWithChildren} from 'react';
import {View,ScrollView,TextInput,StyleSheet,TextInputProps} from 'react-native';
import Svg,{Path,Polygon,Rect,Circle} from 'react-native-svg';
import {Type,Tap,GlassCard,Avatar,Chip} from './controls';
import {space as s,color as c,layout as l,radius as r} from './theme';
import {Profile,wardrobe} from './player';

export const ui=StyleSheet.create({
  page:{paddingTop:s.top,paddingHorizontal:s.side,paddingBottom:s.xxl,gap:s.xl,flexGrow:1},
  content:{gap:s.lg}, panel:{padding:s.side,gap:s.lg},
  line:{gap:s.sm,flexWrap:'wrap',flexDirection:'row',alignItems:'center'},
  intro:{fontSize:s.section,fontWeight:'800',letterSpacing:-.4},
  number:{fontSize:s.greeting,fontWeight:'900',letterSpacing:-.8},
  input:{borderRadius:r.small,borderColor:c.line,borderWidth:s.hair,minHeight:s.button,color:c.text,
    paddingHorizontal:s.lg,fontSize:s.body,backgroundColor:c.inset},
  muted:{color:c.textMuted},center:{textAlign:'center'},accent:{color:c.volt},
  danger:{color:c.coral},progress:{height:s.sm,backgroundColor:c.line,overflow:'hidden',borderRadius:r.pill},
  art:{height:s.cardTop,borderRadius:r.card,overflow:'hidden',backgroundColor:c.surface},
  circle:{width:s.status,height:s.status,borderRadius:r.pill,backgroundColor:c.surface2},
  grid:{flex:1,minWidth:'42%',gap:s.sm},
  overlay:{...StyleSheet.absoluteFillObject,justifyContent:'flex-end',backgroundColor:c.dim},
  centered:{flexGrow:1,justifyContent:'center',gap:s.xl},
  heading:{fontWeight:'900',fontSize:s.tabSpace/2,lineHeight:s.top,letterSpacing:-1.6,textTransform:'uppercase'}
});
export function Page({title,back,children,tabs=false,subtitle}:PropsWithChildren<{
  title?:string;back?:()=>void;tabs?:boolean;subtitle?:string}>) {
  return <ScrollView keyboardShouldPersistTaps="handled" style={l.fill} showsVerticalScrollIndicator={false}
      contentContainerStyle={[ui.page,tabs && {paddingBottom:s.sheetBottom}]}>
    {(back||title) && <View style={l.stack}>
      {back && <Link label="← Back" onPress={back}/>}
      {!!title && <Type accessibilityRole="header" style={l.title}>{title}</Type>}
      {!!subtitle && <Type style={l.caption}>{subtitle}</Type>}
    </View>}
    {children}
  </ScrollView>;
}
export function Label({children}:PropsWithChildren) {
  return <Type style={[l.label,ui.accent]}>{children}</Type>;
}
export function Heading({children}:PropsWithChildren) {
  return <Type accessibilityRole="header" style={ui.intro}>{children}</Type>;
}
export function Note({children}:PropsWithChildren) {
  return <Type style={l.caption}>{children}</Type>;
}
export function Panel({children}:PropsWithChildren) {
  return <GlassCard style={ui.panel}>{children}</GlassCard>;
}
export function Field({placeholder,...other}:TextInputProps) {
  return <TextInput style={ui.input} accessibilityLabel={placeholder} placeholder={placeholder}
    placeholderTextColor={c.textMuted} selectionColor={c.volt} autoCorrect={false}
    autoCapitalize="none" {...other}/>;
}
export function Link({label,onPress,danger=false}:{label:string;onPress:()=>void;danger?:boolean}) {
  return <Tap label={label} onPress={onPress} style={{justifyContent:'center',minHeight:s.touch}}>
    <Type style={[l.body,danger?ui.danger:ui.accent]}>{label}</Type>
  </Tap>;
}
export function Picker({value,onChange}:{value:number;onChange:(n:number)=>void}) {
  return <View style={{gap:s.sm}}>
    {[[1,2,3,4],[5,6,7,0]].map(row=><View style={[l.row,{gap:s.sm}]} key={row[0]}>
    {row.map(day=><View style={{flex:1,minWidth:s.touch}} key={day}>
      <Tap label={day?day+(day===1?' day':' days'):'Skip'} onPress={()=>onChange(day===value?0:day)}
        style={[l.center,{minHeight:s.touch,borderRadius:r.small,backgroundColor:day===value?c.volt:c.glassLight}]}>
        <Type style={[l.body,{color:day===value?c.voltInk:c.text}]}>{day?day:'Skip'}</Type>
      </Tap>
    </View>)}
    </View>)}
  </View>;
}

export function Waterfall() {
  return <View accessible accessibilityLabel="Waterfall in the mountains" style={ui.art}>
    <Svg viewBox="0 0 330 142" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
      <Rect width="330" height="142" fill={c.inset}/>
      <Circle cx="235" cy="38" r="25" fill={c.volt}/>
      <Polygon points="0,96 51,28 75,51 125,14 242,103 330,29 330,142 0,142" fill={c.mapRoad}/>
      <Path d="M0 60 L56 76 128 41 178 62 210 49 238 78 330 64 V142 H0Z" fill={c.surface2}/>
      <Path d="M33 67L105 50 128 58H208L251 41 301 77 210 69H124Z" fill={c.activeEdge}/>
      <Path d="M125 58H203L235 125H102Z" fill={c.lavender}/>
      <Path d="M132 58H176L182 120H113Z M185 58H190L213 117H201Z" fill={c.volt}/>
      <Path d="M0 106L54 88 106 112 166 120 278 95 330 77V142H0Z" fill={c.mapWater}/>
      <Path d="M76 110L154 98 230 109 172 119Z M128 128L193 124 247 129 133 132Z" fill={c.lavender}/>
      <Path d="M86 107L154 101 197 107 140 111Z M114 117L172 114 192 118 142 120Z" fill={c.volt}/>
    </Svg>
  </View>;
}

export function Portrait({profile:p}:{profile:Profile}) {
  const index=wardrobe.findIndex(item=>item.name===p.equipped);
  return <View style={[l.center,{height:s.stat,width:s.stat}]}>
    <View style={{transform:[{scale:2}]}}><Avatar letter={p.name[0].toUpperCase()} accent={c.volt}/></View>
    <View style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 80 80">
        {index===0 && <Path d="M13 31Q17 7 40 7T65 30H76V35H13Z" fill={c.volt} stroke={c.bg} strokeWidth={3}/>}
        {index===1 && <Path d="M53 31Q72 22 73 39V66H49V55H66V40H53Z" fill={c.coral} stroke={c.bg} strokeWidth={2}/>}
        {index===2 && <Path d="M16 54Q40 68 64 54L61 65 56 67 62 77 51 79 46 68Q30 73 17 65Z" fill={c.lavender} stroke={c.bg} strokeWidth={2}/>}
        {index===3 && <Path d="M56 47L69 54V68L56 75 43 68V54Z M53 55V66H59V55Z" fillRule="evenodd" fill={c.gold} stroke={c.goldRim} strokeWidth={2}/>}
      </Svg>
    </View>
  </View>;
}
