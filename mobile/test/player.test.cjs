const test = require('node:test');
const assert = require('node:assert/strict');
const {timer,pace,monday,goalDays,displayName}=require('../.expo/test/player.js');

test('active days count once even with multiple sessions',()=>{
  assert.equal(goalDays({week:[{sessions:2},{sessions:0,rest:true},{sessions:1}]}),2);
  assert.equal(monday('2026-01-04'),'2025-12-29');
});
test('server summaries display duration, mode and limited GPS accurately',()=>{
  assert.equal(timer(3605),'60:05');
  assert.equal(pace(180,0),'—');
  assert.equal(pace(600,2),"5'00\"");
  assert.equal(displayName('FIRST_SESSION'),'First Session');
});

const {project,frame,pan,viewport,zoomLevel}=require('../.expo/test/tiles.js');
const london={latitude:51.5033,longitude:-.1196};

test('no GPS means a world overview without a user pin',()=>{
  assert.deepEqual(frame([],360,210,false),{x:.5,y:.5,z:1});
  assert.deepEqual(project({latitude:0,longitude:0}),{x:.5,y:.5});
  assert.equal(zoomLevel(24),19);
  assert.equal(zoomLevel(-2),0);
});

test('live map follows the latest fix and saved map fits the entire trace',()=>{
  const trace=[london,{latitude:51.512,longitude:-.094},{latitude:51.49,longitude:-.06}];
  const last=trace.at(-1);
  const live=viewport(frame(trace,345,210,true),345,210);
  assert.ok(Math.abs(live.position(last).x-172.5)<=.5);
  assert.ok(Math.abs(live.position(last).y-105)<=.5);
  const saved=viewport(frame(trace,345,210,false),345,210);
  for(const point of trace){
    const {x,y}=saved.position(point);
    assert.ok(x>40 && x<305 && y>40 && y<170);
  }
});

test('tile requests stay in bounds at poles and the date line',()=>{
  const crossing=[{latitude:0,longitude:179.998},{latitude:0,longitude:-179.998}];
  assert.ok(frame(crossing,360,210,false).z>=15);
  for(const route of [crossing,[{latitude:90,longitude:0}],[{latitude:-90,longitude:0}]]){
    const map=viewport(frame(route,360,210,false),360,210);
    for(const {path,left,top} of map.tiles){
      const [z,x,y]=path.replace('.png','').split('/').map(Number);
      assert.ok(x>=0 && y>=0 && x<2**z && y<2**z);
      assert.ok(left<360 && top<210 && left>-256 && top>-256);
    }
  }
});

test('short routes open at street level and dragging moves the overlay with the tiles',()=>{
  const route=[london,{latitude:51.5036,longitude:-.1192}];
  const camera=frame(route,330,210,false);
  assert.equal(camera.z,18);
  const before=viewport(camera,330,210).position(london);
  const after=viewport(pan(camera,60,-28),330,210).position(london);
  assert.deepEqual(after,{x:before.x+60,y:before.y-28});
});

test('workout IDs use UUID v4 bits without requiring browser randomUUID',()=>{
  const {workoutId}=require('../.expo/test/workoutId.js');
  assert.equal(workoutId(new Uint8Array(16).fill(255)),'ffffffff-ffff-4fff-bfff-ffffffffffff');
  assert.equal(workoutId(new Uint8Array(16)),'00000000-0000-4000-8000-000000000000');
});

test('a checkpoint tapped after panning uses the same map pixel, including wrapped tiles',()=>{
  const {separation}=require('../.expo/test/tiles.js');
  const view=viewport(pan(frame([london],380,260,false),70,-31),380,260);
  const pin=view.coordinate(125,88);
  const screen=view.position(pin);
  assert.ok(Math.abs(screen.x-125)<.001 && Math.abs(screen.y-88)<.001);
  assert.ok(separation(london,pin)>20);
  assert.equal(separation(london,london),0);
});
