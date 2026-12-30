import { Platform, StyleSheet } from 'react-native';

export const color = {
  webGlass:'rgba(18,24,32,.72)',
  bg: '#0B0F14', surface: '#10161E', surface2: '#161E28', volt: '#C8F542',
  voltInk: '#141A05', lavender: '#B9A7FF', coral: '#FF7A59', gold: '#F5BC45',
  goldRim: '#9A6A12', text: '#F4F6F0', textMuted: '#93A1B0',
  line: 'rgba(255,255,255,0.10)', glass: 'rgba(22,30,40,0.72)',
  glassLight: 'rgba(255,255,255,0.08)', mapGround: '#0E141B',
  mapRoad: '#1C2632', mapPark: '#14231C', mapWater: '#12222E',
  sub: '#D6DEE6', active: 'rgba(200,245,66,.13)', activeEdge: 'rgba(200,245,66,.3)',
  xp: 'rgba(185,167,255,.14)', xpEdge:'rgba(185,167,255,.32)', pale:'#D9CFFF',
  goldInk:'#8A5A00', darkGlass:'rgba(16,22,30,.85)', dim:'rgba(0,0,0,.5)',
  bezel:'#222A35', night:'#05080B', clear:'transparent', inset:'#131C26',
  minor:'#1D2733', roadLabel:'#5B6B7A', flagLabel:'#FFA68F', parkLabel:'#4E6B57',
  bright:'#FFE29A', amber:'#E8A317', lakeLabel:'#5E7488'
};
export const space = {xxs:2, xs:4, sm:8, md:12, lg:16, side:20, xl:24, xxl:32, top:52,
  frame:11, tabSpace:100, sheetBottom:112, button:56, touch:48, hero:88, stat:78,
  previewWidth:390, previewHeight:844, frameWidth:368, frameHeight:822, minHeight:690,
  compactHeight:750, mapHeight:210, status:58, coin:28, avatar:28, step:28,
  sheetInset:18, statTop:30, statBottom:22, recSide:22, sheetGap:9, tabHeight:70,
  cardTop:142, tabLift:-26, recenterBottom:452, bottom:26, mapOffset:352,
  notch:104, halo:48, badge:40, marker:20, tabIcon:21, icon:18, mini:12,
  hair:1, edge:3, axis:0, overlap:-7, tiny:6, dot:7, xpHeight:32, statusHeight:34,
  buttonCompact:52, mapShift:4, mapButton:16, compactGap:6, routeText:13.5, captionInset:4, leadWidth:182, iconSmall:16, routeHeight:324, frameTop:10, tabLabel:10.5,
  caption:13, captionLine:20, title:28, section:20, body:16, label:11, display:56, timer:64,
  greeting:27, routeTitle:24, recValue:22, copy:13.5, chipText:11.5, footer:12.5,
  gap:10, node:14, sideInset:36, tabInset:7, radiusStroke:1.5};
export const radius = {sheet:32,card:24,small:16,pill:999,route:28,tabs:30,highlight:22,
  phone:56,screen:46,map:26};
export const motion = {press:120,change:180,bob:2400,pop:300,sweep:800,spring:{damping:18,stiffness:180}};
export const fontMap = 'sans-serif';
export const heavy = Platform.select({web:{fontFamily:'"Segoe UI", Helvetica, Arial, sans-serif'},default:{}});

export const layout = StyleSheet.create({
  fill:{flex:1,backgroundColor:color.bg},
  row:{flexDirection:'row',alignItems:'center'},
  between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  center:{alignItems:'center',justifyContent:'center'},
  webBlur:{backgroundColor:color.webGlass,backdropFilter:'blur(22px) saturate(140%)'} as import('react-native').ViewStyle,
  glass:{overflow:'hidden',backgroundColor:color.glass,borderColor:color.line,borderWidth:space.hair,
    borderRadius:radius.card},
  action:{minHeight:space.button,borderRadius:radius.pill,alignItems:'center',justifyContent:'center',
    paddingHorizontal:space.md,borderWidth:space.hair,borderColor:color.line},
  glow:{shadowColor:color.volt,shadowOffset:{width:0,height:space.sm},shadowRadius:space.lg,shadowOpacity:.35},
  screen:{backgroundColor:color.bg,overflow:'hidden',flex:1},
  label:{fontSize:space.label,fontWeight:'800',letterSpacing:1.5,textTransform:'uppercase'},
  body:{fontSize:space.body,lineHeight:space.xl,fontWeight:'600'},
  caption:{fontSize:space.copy,lineHeight:space.captionLine,color:color.textMuted},
  title:{fontWeight:'900',fontSize:space.title,letterSpacing:-.5,textTransform:'uppercase'},
  display:{fontWeight:'900',fontSize:space.display,letterSpacing:-1,textTransform:'uppercase'},
  timer:{fontWeight:'900',fontSize:space.hero,letterSpacing:-4,lineHeight:space.hero,fontVariant:['tabular-nums']},
  fixed:{position:'absolute',left:space.md,right:space.md},
  card:{padding:space.lg,gap:space.md},
  stack:{gap:space.sm},
  badge:{borderRadius:radius.pill,paddingHorizontal:space.md,flexDirection:'row',alignItems:'center',gap:space.tiny,
    borderWidth:space.hair,borderColor:color.line,backgroundColor:color.glass},
  shadow:{shadowOffset:{width:0,height:space.sm},shadowOpacity:.5,shadowColor:color.night,shadowRadius:space.lg}
});
