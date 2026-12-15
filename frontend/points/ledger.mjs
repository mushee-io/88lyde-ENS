// Local-only deterministic event ledger. No token or monetary accounting.
import {createHash} from "node:crypto";
const HASH=/^0x[0-9a-f]{64}$/i, ADDRESS=/^0x[0-9a-f]{40}$/i;
const ZERO="0x"+"0".repeat(40);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const lower=(v,re)=>{if(typeof v!=="string"||!re.test(v))throw Error("Invalid event identifier");return v.toLowerCase();};
export function policyOf(p){
 if(!p||!integer(p.version,1,1e9)||!integer(p.registration,0,1e9)||!integer(p.renewal,0,1e9)||!integer(p.confirmations,1,100)||!integer(p.maxBlocks,1,10000)||!integer(p.registrationDailyCap,1,100)||!integer(p.renewalDailyCap,1,100)||!integer(p.renewalCooldownSeconds,86400,365*86400))throw Error("Invalid points policy");
 return {version:p.version,registration:p.registration,renewal:p.renewal,confirmations:p.confirmations,maxBlocks:p.maxBlocks,registrationDailyCap:p.registrationDailyCap,renewalDailyCap:p.renewalDailyCap,renewalCooldownSeconds:p.renewalCooldownSeconds};
}
export function identityOf(chainId,registrar,policy){
 if(chainId!==31337)throw Error("Local chain only");
 const address=lower(registrar,ADDRESS);if(address===ZERO)throw Error("Zero registrar");
 const p=policyOf(policy);
 return {chainId,registrar:address,policyHash:createHash("sha256").update(JSON.stringify(p)).digest("hex"),policy:p};
}
export function emptyLedger(identity){return {schema:2,identity,blocks:[],syncedAt:null};}
export function normalizeBlock(b){
 if(!b||!integer(b.number,0,Number.MAX_SAFE_INTEGER)||!integer(b.timestamp,0,Number.MAX_SAFE_INTEGER))throw Error("Invalid block");
 return {number:b.number,hash:lower(b.hash,HASH),parentHash:lower(b.parentHash,HASH),timestamp:b.timestamp};
}
function eventOf(e,block,identity){
 if(!e||e.removed||e.blockHash?.toLowerCase()!==block.hash||e.blockNumber!==block.number||e.address?.toLowerCase()!==identity.registrar||!integer(e.logIndex,0,Number.MAX_SAFE_INTEGER)||!integer(e.transactionIndex,0,Number.MAX_SAFE_INTEGER))throw Error("Invalid or foreign event");
 if(!["Registered","Renewed"].includes(e.kind))throw Error("Unsupported reward event");
 const account=lower(e.account,ADDRESS);if(account===ZERO)throw Error("Zero reward recipient");
 const tx=lower(e.transactionHash,HASH),node=lower(e.node,HASH);
 if(!integer(e.expires,block.timestamp+1,Number.MAX_SAFE_INTEGER))throw Error("Invalid expiry");
 const id=[identity.chainId,identity.registrar,tx,e.logIndex].join(":");
 return {id,kind:e.kind,account,node,expires:e.expires,transactionHash:tx,logIndex:e.logIndex,transactionIndex:e.transactionIndex,points:identity.policy[e.kind==="Registered"?"registration":"renewal"]};
}
export function appendBlock(ledger,raw,events){
 const b=normalizeBlock(raw),previous=ledger.blocks.at(-1);
 if(b.number!==(previous?previous.number+1:0)||(previous&&(b.parentHash!==previous.hash||b.timestamp<previous.timestamp)))throw Error("Non-contiguous canonical block");
 if(ledger.blocks.length>=ledger.identity.policy.maxBlocks)throw Error("Local history limit exceeded; no truncation");
 const seen=new Set(ledger.blocks.flatMap(x=>x.events.map(e=>e.id)));
 const positions=new Set(), registered=new Set(), lastRenewal=new Map(), daily=new Map();
 const p=ledger.identity.policy;
 function countKey(account,kind,time){return [account,kind,Math.floor(time/86400)].join(":");}
 // Replay eligibility from canonical events, including denied registrations: a name has only one first registration.
 function remember(e,time){
  if(e.kind==="Registered")registered.add(e.node);
  if(e.kind==="Renewed"&&e.eligible)lastRenewal.set(e.node,time);
  if(e.eligible){const k=countKey(e.account,e.kind,time);daily.set(k,(daily.get(k)||0)+1);}
 }
 for(const old of ledger.blocks)for(const e of old.events)remember(e,old.timestamp);
 const normalized=events.map(e=>eventOf(e,b,ledger.identity)).sort((a,z)=>a.logIndex-z.logIndex);
 for(const e of normalized){
  if(seen.has(e.id)||positions.has(e.logIndex))throw Error("Duplicate reward event");seen.add(e.id);positions.add(e.logIndex);
  const k=countKey(e.account,e.kind,b.timestamp),cap=e.kind==="Registered"?p.registrationDailyCap:p.renewalDailyCap;
  const reason=e.kind==="Registered"&&registered.has(e.node)?"repeat-registration"
   :e.kind==="Renewed"&&lastRenewal.has(e.node)&&b.timestamp-lastRenewal.get(e.node)<p.renewalCooldownSeconds?"renewal-cooldown"
   :(daily.get(k)||0)>=cap?"daily-cap":null;
  e.eligible=reason===null;e.reason=reason;if(!e.eligible)e.points=0;
  remember(e,b.timestamp);
 }
 ledger.blocks.push({...b,events:normalized});
 return ledger;
}
export function validateLedger(raw,identity){
 if(!raw||raw.schema!==2||JSON.stringify(raw.identity)!==JSON.stringify(identity)||!Array.isArray(raw.blocks)||raw.blocks.length>identity.policy.maxBlocks)throw Error("Ledger identity or policy changed; use a new local ledger");
 const result=emptyLedger(identity);
 for(const b of raw.blocks){
  appendBlock(result,b,b.events.map(e=>({...e,address:identity.registrar,blockHash:b.hash,blockNumber:b.number})));
  if(JSON.stringify(result.blocks.at(-1))!==JSON.stringify(b))throw Error("Ledger contents failed validation");
 }
 if(raw.syncedAt!==null&&!integer(raw.syncedAt,0,Number.MAX_SAFE_INTEGER))throw Error("Invalid sync time");
 result.syncedAt=raw.syncedAt;return result;
}
export function balances(ledger){
 const accounts=new Map();
 for(const b of ledger.blocks)for(const e of b.events){
  const a=accounts.get(e.account)||{points:0n,registrations:0,renewals:0,history:[]};
  if(!e.eligible)continue;
  a.points+=BigInt(e.points);if(e.kind==="Registered")a.registrations++;else a.renewals++;
  a.history.push({...e,blockNumber:b.number,blockHash:b.hash,timestamp:b.timestamp});accounts.set(e.account,a);
 }
 return Object.fromEntries([...accounts].sort(([a],[b])=>a.localeCompare(b)).map(([account,v])=>[account,{points:v.points.toString(),registrations:v.registrations,renewals:v.renewals,history:v.history.slice(-20).reverse()}]));
}
export async function reconcile(raw,identity,source,now=Date.now){
 const next=validateLedger(raw,identity);
 const head=normalizeBlock(await source.head());
 const target=head.number-identity.policy.confirmations;
 if(target>=identity.policy.maxBlocks)throw Error("Local history limit exceeded");
 // Walk back to a common ancestor; discard orphaned credits and credits no longer deep enough.
 while(next.blocks.length){
  const tip=next.blocks.at(-1);
  if(tip.number<=target){
   const actual=normalizeBlock(await source.block(tip.number));
   if(actual.number===tip.number&&actual.hash===tip.hash)break;
  }
  next.blocks.pop();
 }
 for(let n=next.blocks.length;n<=target;n++){
  const b=normalizeBlock(await source.block(n));
  if(b.number!==n)throw Error("Unexpected block height");
  appendBlock(next,b,await source.events(b));
 }
 // Fail the entire sync if the selected head or its confirmed ancestor changed.
 const check=normalizeBlock(await source.block(head.number));
 if(check.hash!==head.hash)throw Error("Head reorganized during scan");
 const tip=next.blocks.at(-1);
 if(tip&&(await source.block(tip.number)).hash.toLowerCase()!==tip.hash)throw Error("Confirmed chain changed during scan");
 const current=normalizeBlock(await source.head());
 if(current.number!==head.number||current.hash!==head.hash)throw Error("Head changed during scan; retry");
 next.syncedAt=now();
 return next;
}
export function dashboard(ledger,account){
 const a=lower(account,ADDRESS);
 const value=balances(ledger)[a]||{points:"0",registrations:0,renewals:0,history:[]};
 return {mode:"local-only",chainId:ledger.identity.chainId,registrar:ledger.identity.registrar,account:a,policy:ledger.identity.policy,syncedAt:ledger.syncedAt,indexedBlock:ledger.blocks.at(-1)?.number??null,...value,conversionEnabled:false,withdrawalsEnabled:false,paymentsEnabled:false};
}
