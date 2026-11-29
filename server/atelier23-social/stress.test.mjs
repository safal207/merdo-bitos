import test from "node:test";
import assert from "node:assert/strict";
import {request} from "node:http";
import {randomUUID} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {performance} from "node:perf_hooks";
import {createSocialServer,TARGETS} from "./server.mjs";
const origin="https://safal207.github.io",secret="stress-test-only-secret-not-for-production";
test("1000 simulated visitors, concurrent taps, retries, source limits and SQLite integrity",{timeout:120000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),"atelier-stress-")),file=join(dir,"test.sqlite");
 const now=1700000040000,options={file,origin,secret,clock:()=>now};
 let instance,port;
 const start=async()=>{instance=createSocialServer(options);await new Promise(r=>instance.server.listen(0,"127.0.0.1",r));port=instance.server.address().port};
 const stop=async()=>{await new Promise(r=>instance.server.close(r));instance.db.close();instance=null};
 const timings=[];
 function call(address,path,body,token){
  const before=performance.now(),payload=body===undefined?null:JSON.stringify(body);
  return new Promise((resolve,reject)=>{
   const req=request({hostname:"127.0.0.1",port,path,localAddress:address,agent:false,method:payload===null?"GET":"POST",headers:{Origin:origin,...(payload===null?{}:{"Content-Type":"application/json","Content-Length":Buffer.byteLength(payload)}),...(token?{Authorization:"Bearer "+token}:{})}},res=>{
    let text="";res.setEncoding("utf8");res.on("data",c=>text+=c);res.on("end",()=>{try{timings.push(performance.now()-before);resolve({status:res.statusCode,body:JSON.parse(text)})}catch(e){reject(e)}});
   });
   req.on("error",reject);req.setTimeout(10000,()=>req.destroy(Error("request timeout")));req.end(payload??undefined);
  });
 }
 const expected=Object.fromEntries(TARGETS.map(t=>[t,0]));
 let unique=0,duplicates=0,blocked=0,visitors=0;
 try{
  await start();const begin=performance.now();
  // Distinct actual loopback source addresses; no spoofed forwarding headers.
  for(let offset=0;offset<1000;offset+=25)await Promise.all(Array.from({length:25},async(_,j)=>{
   const i=offset+j,ip="127.1."+Math.floor(i/250)+"."+(i%250+1);
   const session=await call(ip,"/v1/session",{});assert.equal(session.status,201);visitors++;
   const target=TARGETS[i%TARGETS.length],eventId=randomUUID(),token=session.body.token;
   const batch=await Promise.all([eventId,eventId,randomUUID(),randomUUID()].map(id=>call(ip,"/v1/likes",{target,eventId:id},token)));
   assert.ok(batch.every(r=>r.status===200));assert.equal(batch.filter(r=>r.body.duplicate).length,1);
   unique+=3;duplicates++;expected[target]+=3;
  }));
  const attacker="127.2.0.1",session=await call(attacker,"/v1/session",{});assert.equal(session.status,201);
  const attack=await Promise.all(Array.from({length:100},()=>call(attacker,"/v1/likes",{target:"navy",eventId:randomUUID()},session.body.token)));
  assert.equal(attack.filter(r=>r.status===200).length,30);assert.equal(attack.filter(r=>r.status===429).length,70);blocked+=70;expected.navy+=30;
  // Shared address: 100 simultaneous session requests, followed by three real taps each.
  const nat=await Promise.all(Array.from({length:100},()=>call("127.3.0.1","/v1/session",{})));
  assert.equal(nat.filter(r=>r.status===201).length,100);
  const natResults=await Promise.all(nat.flatMap((r,i)=>Array.from({length:3},()=>call("127.3.0.1","/v1/likes",{target:TARGETS[i%TARGETS.length],eventId:randomUUID()},r.body.token))));
  assert.equal(natResults.filter(r=>r.status===200).length,300);
  for(let i=0;i<100;i++)expected[TARGETS[i%TARGETS.length]]+=3;
  // Session-churn attack: 12 sessions attempt 30 taps each in the same source window.
  const churn=await Promise.all(Array.from({length:12},()=>call("127.4.0.1","/v1/session",{})));
  assert.ok(churn.every(r=>r.status===201));
  // Activate all 12 first to make the maximum budget deterministic.
  const initial=await Promise.all(churn.map(r=>call("127.4.0.1","/v1/likes",{target:"navy",eventId:randomUUID()},r.body.token)));
  assert.ok(initial.every(r=>r.status===200));
  let churnAccepted=12,churnBlocked=0;
  for(const session of churn){
   const rs=await Promise.all(Array.from({length:29},()=>call("127.4.0.1","/v1/likes",{target:"navy",eventId:randomUUID()},session.body.token)));
   churnAccepted+=rs.filter(r=>r.status===200).length;churnBlocked+=rs.filter(r=>r.status===429).length;
  }
  assert.equal(churnAccepted,156);assert.equal(churnBlocked,204);expected.navy+=churnAccepted;
  const totalExpected=unique+30+300+churnAccepted;
  const stats=(await call("127.0.0.1","/v1/stats")).body;
  assert.deepEqual(stats.counts,expected);
  assert.equal(instance.db.prepare("SELECT count(*) AS n FROM events").get().n,totalExpected);
  assert.equal(instance.db.prepare("SELECT sum(n) AS n FROM totals").get().n,totalExpected);
  assert.equal(Object.values(instance.db.prepare("PRAGMA integrity_check").get())[0],"ok");
  await stop();await start();assert.deepEqual((await call("127.0.0.1","/v1/stats")).body,stats);
  timings.sort((a,b)=>a-b);
  console.log("STRESS_RESULT "+JSON.stringify({visitors,acceptedVisitorTaps:unique,duplicateRetries:duplicates,acceptedAttackTaps:30,blockedAttackTaps:blocked,sharedIpSessionsAccepted:100,sharedIpSessionsBlocked:0,sharedIpTapsAccepted:300,churnAccepted,churnBlocked,totalCommitted:totalExpected,requests:timings.length,p95Ms:Math.round(timings[Math.ceil(timings.length*.95)-1]),elapsedMs:Math.round(performance.now()-begin),integrity:"ok",restart:"pass"}));
 }finally{if(instance)await stop();await rm(dir,{recursive:true,force:true})}
});
