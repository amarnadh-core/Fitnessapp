import React,{useState} from 'react';
import {View,Platform,useWindowDimensions,StatusBar} from 'react-native';
import {Explore} from './src/Explore';
import {Recording} from './src/Recording';
import {Toast} from './src/controls';
import {color as c,space as s,radius as r,layout as l} from './src/theme';
import {metrics} from './src/mock';

function Preview() {
  const [target,start]=useState<boolean|null>(null);
  const [notice,setNotice]=useState('');
  const timeout=React.useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  React.useEffect(()=>()=>clearTimeout(timeout.current),[]);
  const notify=(message:string)=>{
    clearTimeout(timeout.current);
    setNotice(message);
    timeout.current=setTimeout(()=>setNotice(''),2600);
  };
  return <View style={l.screen}>
    {target===null?<Explore start={route=>{setNotice('');start(route)}}
      onTab={name=>{if(name!=='Explore')notify(name+' · Next preview')}}
      onInfo={name=>notify(name==='center'?'Centered on you.':'Route options · Next preview')}/> :
      <Recording target={target} onExit={seconds=>{
        start(null);
        notify(seconds?'Demo walk · '+metrics(seconds).timer:'Session discarded.');
      }}/>}
    {!!notice && <View pointerEvents="none" style={[l.fixed,{top:s.status}]}><Toast message={notice}/></View>}
  </View>;
}

export default function App() {
  const {width,height}=useWindowDimensions();
  const frame=Platform.OS==='web' && width>s.previewWidth+s.xl;
  return <View style={[l.fill,l.center]}>
    <StatusBar barStyle="light-content"/>
    <View style={frame?{width:s.previewWidth,height:Math.min(s.previewHeight,height),
        padding:s.frame,borderRadius:r.phone,backgroundColor:c.bezel}:{width:'100%',height:'100%'}}>
      <View style={[l.screen,frame && {borderRadius:r.screen}]}>
        <Preview/>
        {frame && <View pointerEvents="none" style={{position:'absolute',top:s.frameTop,alignSelf:'center',
          width:s.notch,height:s.bottom,borderRadius:r.pill,backgroundColor:c.night}}/>}
      </View>
    </View>
  </View>;
}
