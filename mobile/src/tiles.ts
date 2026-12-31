export type Coordinate={latitude:number;longitude:number};
type Pixel={x:number;y:number};
export const tileSize=256;
const limit=85.05112878;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export const zoomLevel=(z:number)=>clamp(Math.floor(z),0,19);

// Web Mercator in world fractions. Unwrap around the first point for date-line crossings.
export function project(point:Coordinate,anchor=point.longitude):Pixel {
  const latitude=clamp(point.latitude,-limit,limit)*Math.PI/180;
  const delta=point.longitude-anchor;
  return {x:(anchor+180+delta-360*Math.round(delta/360))/360,
    y:clamp((1-Math.asinh(Math.tan(latitude))/Math.PI)/2,0,1)};
}

export function frame(points:Coordinate[],width:number,height:number,live:boolean){
  if(!points.length)return {x:.5,y:.5,z:1};
  const first=points[0].longitude;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const point of points){
    const {x,y}=project(point,first);
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  const scale=Math.min(Math.max(1,width-82)/Math.max(1e-12,right-left),
    Math.max(1,height-88)/Math.max(1e-12,bottom-top));
  const z=Math.min(points.length>1?18:16,zoomLevel(Math.log2(scale/tileSize)));
  const end=project(points[points.length-1],first);
  return live?{...end,z:16}:{x:(left+right)/2,y:(top+bottom)/2,z};
}

export type Camera=ReturnType<typeof frame>;
export function pan(camera:Camera,dx:number,dy:number):Camera {
  const pixels=tileSize*2**camera.z;
  return {x:camera.x-dx/pixels,y:clamp(camera.y-dy/pixels,0,1),z:camera.z};
}

export function viewport(camera:Camera,width:number,height:number) {
  const {x,y,z}=camera;
  const count=2**z;
  const pixels=count*tileSize;
  const left=Math.round(x*pixels-width/2);
  const top=Math.round(clamp(y*pixels-height/2,0,Math.max(0,pixels-height)));
  const tiles=[];
  for(let row=Math.floor(top/tileSize);row<Math.min(count,Math.ceil((top+height)/tileSize));row++){
    for(let col=Math.floor(left/tileSize);col<Math.ceil((left+width)/tileSize);col++){
      const wrapped=((col%count)+count)%count;
      tiles.push({key:z+'/'+col+'/'+row,path:z+'/'+wrapped+'/'+row+'.png',
        left:col*tileSize-left,top:row*tileSize-top});
    }
  }
  function position(point:Coordinate){
    const p=project(point,x*360-180);
    return {x:p.x*pixels-left,y:p.y*pixels-top};
  }
  function coordinate(sx:number,sy:number):Coordinate{
    const frac=clamp((top+sy)/pixels,0,1);
    return {latitude:Math.atan(Math.sinh(Math.PI*(1-2*frac)))*180/Math.PI,
      longitude:(((left+sx)/pixels*360)%360+360)%360-180};
  }
  return {tiles,position,coordinate};
}

export function separation(a:Coordinate,b:Coordinate){
  const rad=Math.PI/180;
  const h=Math.sin((a.latitude-b.latitude)*rad/2)**2+
    Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((a.longitude-b.longitude)*rad/2)**2;
  return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,h))));
}
