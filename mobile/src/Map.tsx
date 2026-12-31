import React,{useMemo,useState} from 'react';
import {PanResponder,Image,Linking,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Path,Polyline} from 'react-native-svg';
import {color as c} from './theme';
import type {Target} from './player';
import {Coordinate,Camera,frame,pan,project,viewport,tileSize,zoomLevel} from './tiles';
export type {Coordinate} from './tiles';

const tileServer=(process.env.EXPO_PUBLIC_TILE_URL||'https://tile.openstreetmap.org').replace(/\/$/,'');
const attribution='https://www.openstreetmap.org/copyright';
// React Native Web forwards this CSS property for touch drags inside scroll views.
const gestureStyle=Platform.OS==='web'?{...StyleSheet.absoluteFillObject,touchAction:'none'}:StyleSheet.absoluteFill;
const headers={'User-Agent':'MoveTogether/1.0 (com.fitnessapp.movetogether; Expo)'};

function Tile({path,left,top,failed}:{path:string;left:number;top:number;failed:(id:string)=>void}) {
  const uri=tileServer+'/'+path;
  return <Image accessible={false} source={Platform.OS==='web'?{uri}:{uri,headers}}
    onError={()=>failed(path)} fadeDuration={0}
    style={{position:'absolute',left,top,width:tileSize,height:tileSize}}/>;
}

type Props={trace?:Coordinate[];goal?:Target;marker?:Coordinate;live?:boolean;onPin?:(point:Coordinate)=>void;recentre?:number};
const empty:Coordinate[]=[];
export function RouteMap({trace=empty,goal,marker,live=false,onPin,recentre}:Props) {
  const [{width,height},size]=useState({width:0,height:0});
  const [missing,mark]=useState<Set<string>>(()=>new Set());
  const [attempt,retry]=useState(0);
  const [manual,move]=useState<Camera>();
  const end=marker??trace.at(-1);
  const focus=end??goal?.target;
  const automatic=useMemo(()=>{
    const points=marker?[marker]:trace;
    const includeFlag=goal && (live || !onPin);
    return frame(includeFlag?[goal.target,...points]:points,width,height,live);
  },[marker,trace,goal,width,height,live,onPin]);
  // Follow new fixes until the user pans or zooms. A new Explore search recentres the map.
  React.useEffect(()=>move(undefined),[recentre,live?undefined:marker]);
  const follow=marker && !live?{...project(marker),z:16}:automatic;
  const camera=manual??follow;
  const current=React.useRef(camera);
  const origin=React.useRef(camera);
  current.current=camera;
  const tap=React.useRef(onPin);
  tap.current=onPin;
  const viewSize=React.useRef({width,height});
  viewSize.current={width,height};
  const drag=useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>!!tap.current,
    onPanResponderRelease:(event,gesture)=>{
      if(Math.abs(gesture.dx)+Math.abs(gesture.dy)>6 || !tap.current)return;
      const {width,height}=viewSize.current;
      const {locationX,locationY}=event.nativeEvent;
      tap.current(viewport(current.current,width,height).coordinate(locationX,locationY));
    },
    onMoveShouldSetPanResponder:(_,gesture)=>Math.abs(gesture.dx)+Math.abs(gesture.dy)>6,
    onPanResponderGrant:()=>{origin.current=current.current},
    onPanResponderMove:(_,gesture)=>{
      if(Math.abs(gesture.dx)+Math.abs(gesture.dy)>6)move(pan(origin.current,gesture.dx,gesture.dy));
    }
  }),[]);
  const {tiles,position}=useMemo(()=>viewport(camera,width,height),[camera,width,height]);
  const path=useMemo(()=>trace.map(point=>{
    const p=position(point);
    return p.x.toFixed(1)+','+p.y.toFixed(1);
  }).join(' '),[trace,position]);
  const flag=goal&&position(goal.target);
  const last=end&&position(end);
  const start=trace.length>1?position(trace[0]):null;
  const zoom=(by:number)=>move({...camera,z:zoomLevel(camera.z+by)});
  return <View style={styles.map} onLayout={({nativeEvent:{layout}})=>size({width:layout.width,height:layout.height})}>
    {!!width && !!height && <>
      <View {...drag.panHandlers} style={gestureStyle}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {tiles.map(({key,...tile})=><Tile {...tile} key={key+':'+attempt}
          failed={path=>mark(prev=>new Set([...prev,path].slice(-40)))}/> )}
        <Svg pointerEvents="none" width={width} height={height} style={StyleSheet.absoluteFill}
          accessibilityLabel={trace.length?'Private GPS route':'Map overview'}>
          {trace.length>1 && <>
            <Polyline points={path} stroke={c.bg} strokeWidth={7} fill="none" strokeLinejoin="round" strokeLinecap="round"/>
            <Polyline points={path} stroke={c.volt} strokeWidth={4} fill="none" strokeLinejoin="round" strokeLinecap="round"/>
          </>}
          {start && <Circle cx={start.x} cy={start.y} r={6} stroke={c.bg} strokeWidth={3} fill={c.volt}/>}
          {flag && <Path d={'M'+flag.x+' '+flag.y+'v-23l18 6 -18 7'} fill={c.coral} stroke={c.bg} strokeWidth={2}/>}
          {last && <>
            <Circle cx={last.x} cy={last.y} r={16} fill={c.active} stroke={c.bg}/>
            <Circle cx={last.x} cy={last.y} r={7} fill={c.volt} stroke={c.bg} strokeWidth={3}/>
          </>}
        </Svg>
        </View>
      </View>
      <View style={styles.buttons}>
        {[1,-1].map(by=><Pressable key={by} accessibilityRole="button"
          accessibilityLabel={by>0?'Zoom in':'Zoom out'} onPress={()=>zoom(by)} style={styles.button}>
          <Text style={styles.symbol}>{by>0?'+':'−'}</Text>
        </Pressable>)}
        {manual && <Pressable accessibilityRole="button" accessibilityLabel="Reset map" style={styles.button}
          onPress={()=>move(undefined)}><Text style={styles.symbol}>↺</Text></Pressable>}
      </View>
      {tiles.some(t=>missing.has(t.path))?<Pressable accessibilityRole="button" accessibilityLabel="Retry map"
        onPress={()=>{mark(new Set());retry(n=>n+1)}} style={styles.hint}>
        <Text style={{color:c.text}}>Retry map</Text>
      </Pressable>:(!focus || (!!onPin && !marker && !goal)) && <Text style={styles.hint}>{live?'Waiting for GPS':'World view'}</Text>}
      <Pressable accessibilityRole="link" onPress={()=>void Linking.openURL(attribution)} style={styles.credit}>
        <Text style={styles.creditText}>© OpenStreetMap contributors</Text>
      </Pressable>
    </>}
  </View>;
}
const styles=StyleSheet.create({
  map:{...StyleSheet.absoluteFillObject,overflow:'hidden',backgroundColor:c.mapGround},
  buttons:{position:'absolute',left:9,top:9,gap:4},
  button:{width:40,height:40,alignItems:'center',justifyContent:'center',borderRadius:12,backgroundColor:c.surface2},
  symbol:{fontSize:23,fontWeight:'700',color:c.volt},
  hint:{position:'absolute',right:9,top:9,color:c.text,backgroundColor:c.surface2,
    borderRadius:8,paddingVertical:5,paddingHorizontal:9,fontSize:12},
  credit:{position:'absolute',bottom:0,left:0,paddingHorizontal:6,paddingVertical:4,backgroundColor:'#ffffffed'},
  creditText:{color:'#162638',fontSize:11,textDecorationLine:'underline'}
});
