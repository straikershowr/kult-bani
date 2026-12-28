import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import pg from 'pg';
import { createApp } from '../server.mjs';

// Deliberately refuse to write to non-test databases.
const enabled=process.env.RUN_INTEGRATION_TESTS==='1';
test('PostgreSQL API: auth, access controls, pricing, atomic concurrency, moves, blocks, guest claims and UI build',{skip:!enabled},async()=>{
  const databaseUrl=process.env.DATABASE_URL;
  assert.ok(databaseUrl&&new URL(databaseUrl).pathname.endsWith('_test'),'Use a dedicated *_test database');
  assert.ok(process.env.CONSENT_DOCUMENT,'Set a clearly marked test-only consent document');
  const pool=new pg.Pool({connectionString:databaseUrl});
  const server=createApp(pool).listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  async function req(path,method='GET',body,cookie,guestAccess){const headers={Accept:'application/json'};if(body!==undefined)headers['Content-Type']='application/json';if(cookie)headers.Cookie=cookie;if(guestAccess)headers.Authorization='Booking '+guestAccess;const response=await fetch(origin+'/api/v1'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});return {status:response.status,body:response.status===204?null:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};}
  async function ok(path,method,body,cookie,status=200){const result=await req(path,method,body,cookie);assert.equal(result.status,status,JSON.stringify(result.body));return result;}
  const suffix=Date.now().toString(36),date=new Date(Date.now()+4*86400000).toISOString().slice(0,10);
  try {
    await ok('/health','GET',undefined,undefined);
    assert.equal((await req('/admin/state')).status,401);
    const admin=await ok('/auth/login','POST',{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD});assert.equal(admin.body.user.role,'admin');
    const version='test-only-v1';await ok('/admin/settings','PUT',{rate:3500,maxGuests:8,open:10,close:23,cancelHours:24,minHours:2,maxHours:6,bookingDays:90,enabled:true,consentVersion:version},admin.cookie);
    const pid='p-'+suffix,eid='e-'+suffix,mid='m-'+suffix;
    await ok('/admin/catalog/program/'+pid,'PUT',{name:'Тестовая программа',description:'Только тест',price:2200,minutes:30,image:'ritual',active:true},admin.cookie);
    await ok('/admin/catalog/extra/'+eid,'PUT',{name:'Тестовая услуга',description:'Только тест',price:650,minutes:0,image:'ritual',active:true},admin.cookie);
    await ok('/admin/catalog/master/'+mid,'PUT',{name:'Тестовый мастер',specialty:'Тест',days:[0,1,2,3,4,5,6],active:true},admin.cookie);
    const makeContact=n=>({name:'Test '+n,phone:'+79990000000',email:'client-'+n+'-'+suffix+'@example.test'});
    const c1=makeContact('one'),c2=makeContact('two');
    const registration=c=>({...c,password:'TestPassword123!',acceptedConsent:true,consentVersion:version});
    const a=await ok('/auth/register','POST',registration(c1),undefined,201),b=await ok('/auth/register','POST',registration(c2),undefined,201);
    assert.equal(a.body.user.role,'client');assert.equal((await req('/admin/state','GET',undefined,a.cookie)).status,403);
    const {rows:[stored]}=await pool.query('SELECT password_hash FROM users WHERE id=$1',[a.body.user.id]);assert.notEqual(stored.password_hash,registration(c1).password);assert.match(stored.password_hash,/^[0-9a-f]{32}:[0-9a-f]{128}$/);
    const selection={date,start:11,duration:3,guests:3,program:pid,extras:[eid],master:mid};
    const price=await ok('/quote','POST',selection);assert.equal(price.body.total,13350);
    const payload=c=>({...selection,contact:c,acceptedConsent:true,consentVersion:version,expectedTotal:13350});
    assert.equal((await req('/bookings','POST',{...payload(c1),expectedTotal:1},a.cookie)).status,409);
    const race=await Promise.all([req('/bookings','POST',payload(c1),a.cookie),req('/bookings','POST',payload(c2),b.cookie)]);
    assert.deepEqual(race.map(r=>r.status).sort(),[201,409],JSON.stringify(race));
    const winner=race.findIndex(r=>r.status===201),booking=race[winner].body.booking,owner=winner===0?a:b,other=winner===0?b:a,contactWinner=winner===0?c1:c2;
    assert.equal(booking.total,13350);assert.equal((await req('/bookings/'+booking.id,'GET',undefined,other.cookie)).status,404);
    assert.equal((await ok('/me/bookings','GET',undefined,owner.cookie)).body.bookings.length,1);
    assert.equal((await ok('/me/bookings','GET',undefined,other.cookie)).body.bookings.length,0);
    const publicData=await ok('/public','GET');assert.ok(publicData.body.occupied.some(o=>o.date===date&&o.start===11));assert.ok(!JSON.stringify(publicData.body).includes(contactWinner.email));
    assert.equal((await req('/admin/blocks','POST',{date,start:12,end:13},admin.cookie)).status,409);
    const move=await ok('/bookings/'+booking.id,'PATCH',{...payload(contactWinner),start:15},owner.cookie);assert.equal(move.body.booking.start,15);
    const block=await ok('/admin/blocks','POST',{date,start:11,end:14},admin.cookie,201);
    assert.equal((await req('/bookings','POST',payload(c1),a.cookie)).status,409);
    await ok('/admin/blocks/'+block.body.id,'DELETE',undefined,admin.cookie,204);
    await ok('/bookings/'+booking.id+'/cancel','POST',{},owner.cookie);
    const guest=await ok('/bookings','POST',{...payload(c1),start:18},undefined,201);assert.ok(guest.body.guestAccess);const gid=guest.body.booking.id;
    assert.equal((await req('/bookings/'+gid)).status,404);
    assert.equal((await req('/bookings/'+gid,'GET',undefined,undefined,guest.body.guestAccess)).status,200);
    assert.equal((await req('/bookings/'+gid+'/claim','POST',{},a.cookie,guest.body.guestAccess)).status,200);
    assert.equal((await req('/bookings/'+gid,'GET',undefined,undefined,guest.body.guestAccess)).status,404);
    const state=await ok('/admin/state','GET',undefined,admin.cookie);assert.ok(state.body.bookings.some(x=>x.id===gid));assert.ok(!JSON.stringify(state.body).includes('password_hash'));
    const htmlResponse=await fetch(origin);assert.equal(htmlResponse.status,200);const html=await htmlResponse.text();assert.ok(html.includes('КУЛЬТ БАНИ'));assert.ok(html.includes('Live API adapter'));assert.ok(html.includes('bootLive()'));assert.match(htmlResponse.headers.get('content-security-policy'),/script-src 'self' 'nonce-/);for(const match of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
    await ok('/auth/logout','POST',{},a.cookie,204);assert.equal((await req('/me/bookings','GET',undefined,a.cookie)).status,401);
  }finally{await new Promise(resolve=>server.close(resolve));await pool.end();}
});
