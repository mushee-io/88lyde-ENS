// Public HTTP GETs only. No wallets, signatures, tokens or blockchain RPCs.
import assert from "node:assert/strict";
const origins=["https://ens.lidde.xyz","https://88lyde-ens.vercel.app"];
const paths=["/","/amoy","/amoy/","/amoy/testing","/amoy/testing/","/amoy/testing/?utm_source=chat"];
const release="amoy-hosting-v2";
const expected=process.env.GITHUB_SHA||null;
async function get(origin,path,type){
 const u=origin+path,r=await fetch(u,{redirect:"follow",signal:AbortSignal.timeout(12000),headers:{"cache-control":"no-cache"}});
 assert.equal(r.status,200,u+" HTTP "+r.status);
 assert.ok((r.headers.get("content-type")||"").includes(type),u+" unexpected content-type");
 assert.ok(new URL(r.url).protocol==="https:",u+" insecure redirect");
 return r.text();
}
async function inspect(origin){
 const raw=await get(origin,"/amoy-version.json","json");
 const v=JSON.parse(raw);assert.equal(v.release,release);assert.equal(v.chainId,80002);assert.equal(v.mainnetWrites,false);assert.equal(v.payments,false);
 if(expected&&v.commit)assert.equal(v.commit,expected,"Wrong deployed source commit");
 for(const path of paths){const html=await get(origin,path,"text/html");assert.ok(html.includes('data-release="'+release+'"')&&html.includes('id="delegate"')&&html.includes('id="register"')&&html.includes('src="/app.mjs"'),origin+path+" has stale QA HTML");}
 for(const path of ["/app.mjs","/protocol.mjs","/ethers.min.js","/plan.mjs"])await get(origin,path,"javascript");
 await get(origin,"/style.css","text/css");
 console.log(origin+" HTTP routes and assets passed; source SHA: "+(v.commit??"not exposed")+". No transactions.");
}
for(let attempt=1;attempt<=8;attempt++){
 const checks=await Promise.allSettled(origins.map(inspect));
 checks.forEach((r,i)=>{if(r.status==="rejected")console.log(origins[i]+": "+r.reason.message)});
 if(checks.every(r=>r.status==="fulfilled"))process.exit(0);
 if(attempt<8)await new Promise(r=>setTimeout(r,15000));
}
throw Error("The existing production domains have not both served the expected Amoy build. Inspect Vercel source commit and domain assignment.");
