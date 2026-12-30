const test = require('node:test');
const assert = require('node:assert/strict');
const {initial,complete,reconcile,today,nextMonday,level}=require('../.expo/test/player.js');
const {example}=require('../.expo/test/mock.js');
const walk={mode:'Walk',target:true};
const indoor={mode:'Indoor',target:false,place:'Home'};
const sample=()=>initial('preview',3,'demo');

test('checkpoint bonus requires reaching the target and is awarded once',()=>{
  const gate={...walk,reachGate:true};
  const early=complete(sample(),gate,example.duration-1);
  assert.equal(early.sessions[0].skipped,true);
  const finish=complete(early,gate,example.duration);
  assert.equal(finish.sessions[0].coins,5);
  assert.equal(finish.sessions[0].skipped,false);
  assert.equal(complete(finish,gate,example.duration).sessions[0].coins,2);
});

test('worked example and daily contribution limit',()=>{
  const player=complete(sample(),walk,example.duration);
  assert.equal(player.balance,44);
  assert.equal(player.nodes,6);
  assert.equal(player.sessions[0].unlocked,true);
  assert.equal(player.sessions[0].xp,10);
  assert.equal(player.sessions[0].distance,example.kilometres);
  assert.equal(player.sessions[0].skipped,true);
  const repeat=complete(player,walk,example.duration);
  assert.equal(repeat.sessions[0].xp,0);
  assert.equal(repeat.sessions[0].contributed,false);
  assert.equal(repeat.nodes,6);
});

test('indoor reward only once and no GPS distance',()=>{
  const first=complete(sample(),indoor,30);
  assert.equal(first.sessions[0].distance,0);
  assert.equal(first.sessions[0].coins,2);
  const second=complete(first,indoor,30);
  assert.equal(second.sessions[0].coins,0);
  assert.equal(second.balance,first.balance);
});

test('reconnect settles queued activities once in completion order',()=>{
  const first=complete({...sample(),scenario:'Offline finish'},indoor,30);
  const offline=complete(first,walk,example.duration);
  assert.equal(offline.balance,example.balance);
  const synced=reconcile({...offline,scenario:'Normal'});
  assert.equal(synced.sessions[1].xp,10);
  assert.equal(synced.sessions[0].xp,0);
  assert.equal(synced.balance,example.balance+4);
  assert.deepEqual(reconcile(synced),synced);
});

test('no-target sessions and empty squads still earn daily XP',()=>{
  const result=complete({...sample(),scenario:'Empty squad'},{...walk,target:false,noTargets:true},example.duration);
  assert.equal(result.sessions[0].coins,0);
  assert.equal(result.sessions[0].contributed,false);
  assert.equal(result.sessions[0].xp,10);
});

test('daily coin cap does not stop the timer or erase history',()=>{
  let p=sample();
  for(let i=0;i<17;i++) p=complete(p,walk,example.duration);
  assert.equal(p.balance,example.balance+30);
  assert.equal(p.sessions.length,17);
  assert.equal(p.sessions[0].coins,0);
  assert.equal(p.sessions[0].seconds,example.duration);
});

test('weekly edits wait until the effective date',()=>{
  const draft={...sample(),nextGoal:6,changeOn:nextMonday()};
  assert.equal(reconcile(draft).goal,3);
  assert.equal(reconcile({...draft,changeOn:today()}).goal,6);
  assert.equal(level({...draft,xp:example.nextLevel+5}).xp,5);
});
