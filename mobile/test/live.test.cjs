const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');

// Keep independent device cookies. Never log invite tokens or cookies.
function device(origin) {
  const cookies = new Map();
  let csrf;
  return async function request(path,method='GET',body,expected) {
    if(path==='forgetSession'){
      for (const key of cookies.keys()) if(!key.toLowerCase().includes('device')) cookies.delete(key);
      csrf=undefined;
      return;
    }
    const headers = {Cookie:[...cookies].map(([key,value])=>key+'='+value).join('; ')};
    if (csrf) headers['X-CSRF-TOKEN']=csrf;
    if (body) headers['Content-Type']='application/json';
    const response=await fetch(origin+'/api/'+path,{
      headers,method,body:JSON.stringify(body),redirect:'error'
    });
    for (const value of response.headers.getSetCookie()) {
      const pair=value.split(';')[0];
      const split=pair.indexOf('=');
      cookies.set(pair.slice(0,split),pair.slice(split+1));
    }
    const raw=await response.text();
    if (expected) assert.ok(expected.includes(response.status),path+' returned '+response.status);
    else assert.ok(response.ok,method+' '+path+' returned '+response.status);
    if (!response.ok || !raw) return;
    const result=JSON.parse(raw);
    if (path==='session') csrf=result.token;
    return result;
  };
}

test('Spring mobile flow with isolated device profiles', async t=>{
  const origin=new URL(process.env.LIVE_API);
  assert.ok(['localhost','127.0.0.1'].includes(origin.hostname));
  const a=device(origin.origin), b=device(origin.origin);
  for(const request of [a,b]){
    const username='Live_'+randomUUID().slice(0,10).replace('-','_');
    assert.equal((await request('session')).mode,'guest');
    await request('guest','POST',{username});
    assert.equal((await request('session')).username,username);
    t.after(async()=>{await request('me','DELETE',{password:username})});
    await request('forgetSession');
    assert.equal((await request('session')).username,'');
    await request('guest','POST',{});
    assert.equal((await request('session')).username,username);
    assert.equal((await request('mobile')).profile.username,username);
  }
  await a('me/notifications','PUT',{notifications:true});
  assert.equal((await a('mobile')).profile.notifications,true);
  assert.equal((await b('mobile')).profile.notifications,false);
  await a('me/goal','PUT',{days:4});
  await a('squad','POST',{name:'Test hikers'});
  const revoked=await a('squad/invites','POST');
  await a('squad/invites/'+revoked.id,'DELETE');
  await b('squad/join','POST',{token:revoked.token},[400,403,404,409]);
  const invite=await a('squad/invites','POST');
  await b('squad/join','POST',{token:invite.token});
  assert.equal((await b('mobile')).squad.members.length,2);
  const start={clientId:randomUUID(),mode:'INDOOR',place:'HOME'};
  const active=await a('sessions','POST',start);
  assert.equal((await a('mobile')).active.id,active.id);
  assert.equal((await b('mobile')).active,null);
  const path='sessions/'+active.id;
  await a(path+'/PAUSE','POST');
  await a(path+'/RESUME','POST');
  const saved=await a(path+'/FINISH','POST');
  assert.equal(saved.state,'FINISHED');
  assert.equal((await a(path+'/FINISH','POST')).id,saved.id);
  const dashboard=await a('mobile');
  assert.equal(dashboard.profile.goal,4);
  assert.equal(dashboard.sessions.length,1);
  assert.equal(dashboard.profile.coins,saved.coins);
  assert.equal((await b('mobile')).sessions.length,0);
  await b(path,'GET',undefined,[403,404]);
  await b(path+'/route','GET',undefined,[403,404]);
  await b(path,'DELETE',undefined,[403,404]);
  await a(path,'DELETE');
  assert.equal((await a('mobile')).sessions.length,0);
  const end=Date.now()-60000;
  const offline={session:{clientId:randomUUID(),mode:'WALK'},intervals:[
    {start:new Date(end-180000).toISOString(),end:new Date(end).toISOString(),samples:[{at:new Date(end-50000).toISOString(),fix:{latitude:10,longitude:10,accuracy:5}}]}
  ]};
  const receipt=await b('sessions/offline','POST',offline);
  assert.equal((await b('sessions/offline','POST',offline)).id,receipt.id);
  assert.equal((await b('mobile')).sessions.length,1);
  const route='sessions/'+receipt.id+'/route';
  assert.equal((await b(route)).length,1);
  await a(route,'GET',undefined,[403,404]);
  const feed=(await a('mobile')).feed;
  assert.ok(feed.contributions.length);
  const reaction='squad/activity/'+feed.contributions[0].id+'/reaction';
  await a(reaction,'PUT',{kind:'CHEERS'});
  assert.equal((await b('mobile')).feed.contributions[0].counts.CHEERS,1);
  await a(reaction,'DELETE');
  await b('squad/membership','DELETE');
  assert.equal((await b('mobile')).squad,null);
});
