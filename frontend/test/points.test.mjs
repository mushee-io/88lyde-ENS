import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {identityOf,emptyLedger,appendBlock,reconcile,balances,dashboard,validateLedger} from "../points/ledger.mjs";
import {syncStore,localSnapshot} from "../points/store.mjs";
import {createSource,localRpc} from "../points/source.mjs";
const address=n=>"0x"+n.toString(16).padStart(40,"0"),hash=n=>"0x"+n.toString(16).padStart(64,"0");
const registrar=address(99),alice=address(1),bob=address(2);
const policy={version:1,registration:100,renewal:25,confirmations:2,maxBlocks:100,registrationDailyCap:5,renewalDailyCap:5,renewalCooldownSeconds:365*86400};
const identity=identityOf(31337,registrar,policy);
const block=(n,id=n+1,parent=n)=>({number:n,hash:hash(id),parentHash:hash(parent),timestamp:1000+n});
function event(b,kind="Registered",account=alice,tx=100,idx=0){return {kind,account,node:hash(42),expires:b.timestamp+100,address:registrar,blockHash:b.hash,blockNumber:b.number,transactionHash:hash(tx),logIndex:idx,transactionIndex:0,removed:false};}
function fixture(){
 let chain=Array.from({length:6},(_,i)=>block(i)),logs=new Map(),fail=false,drift=false;
 logs.set(chain[1].hash,[event(chain[1])]);logs.set(chain[2].hash,[event(chain[2],"Renewed",alice,101)]);logs.set(chain[4].hash,[{...event(chain[4],"Registered",bob,102),node:hash(43)}]);
 const source={guard:async()=>{},head:async()=>chain.at(-1),block:async n=>{if(!chain[n])throw Error("Block missing");return chain[n];},events:async b=>{if(fail)throw Error("RPC error");if(drift){chain[chain.length-1]={...chain.at(-1),hash:hash(999)};drift=false;}return logs.get(b.hash)||[];}};
 return {source,extend(){const b=block(chain.length,chain.length+50,BigInt(chain.at(-1).hash));chain.push(b);},fork(){chain=chain.slice(0,2);for(let i=2;i<6;i++){const b=block(i,100+i,BigInt(chain.at(-1).hash));chain.push(b);if(i===2)logs.set(b.hash,[event(b,"Renewed",bob,101)]);}},shorten(){chain=chain.slice(0,3);},fail(){fail=true;},drift(){drift=true;}};
}
test("policy and chain identity validation",()=>{assert.throws(()=>identityOf(80002,registrar,policy));assert.throws(()=>identityOf(31337,registrar,{...policy,registration:-1}));assert.throws(()=>identityOf(31337,registrar,{...policy,confirmations:0}));assert.notEqual(identity.policyHash,identityOf(31337,registrar,{...policy,renewal:1}).policyHash);});
test("confirmation depth, balances, replay idempotence and wallet isolation",async()=>{const f=fixture();let l=await reconcile(emptyLedger(identity),identity,f.source,()=>123);assert.equal(l.blocks.at(-1).number,3);assert.equal(dashboard(l,alice).points,"125");assert.equal(dashboard(l,bob).points,"0");const copy=await reconcile(l,identity,f.source,()=>123);assert.deepEqual(copy,l);f.extend();l=await reconcile(l,identity,f.source);assert.equal(dashboard(l,bob).points,"100");assert.equal(dashboard(l,alice).registrations,1);assert.equal(dashboard(l,alice).renewals,1);assert.equal(dashboard(l,alice).withdrawalsEnabled,false);});
test("reorg removes orphan credit and replays reused tx/log identity",async()=>{const f=fixture();let l=await reconcile(emptyLedger(identity),identity,f.source);f.fork();l=await reconcile(l,identity,f.source);assert.equal(dashboard(l,alice).points,"100");assert.equal(dashboard(l,bob).points,"25");assert.equal(dashboard(l,bob).history[0].transactionHash,hash(101));});
test("shorter chain removes no-longer-confirmed entries",async()=>{const f=fixture();let l=await reconcile(emptyLedger(identity),identity,f.source);f.shorten();l=await reconcile(l,identity,f.source);assert.equal(l.blocks.at(-1).number,0);assert.deepEqual(balances(l),{});});
test("duplicate events, foreign registrar, removed logs, wrong block, malformed recipient, unsupported event rejected",()=>{const b=block(0),e=event(b);for(const es of [[e,e],[e,{...e,transactionHash:hash(101)}],[{...e,address:bob}],[{...e,removed:true}],[{...e,blockHash:hash(99)}],[{...e,account:address(0)}],[{...e,kind:"Transferred"}],[{...e,expires:b.timestamp}]])assert.throws(()=>appendBlock(emptyLedger(identity),b,es));const l=appendBlock(emptyLedger(identity),b,[e]);const b1=block(1);assert.throws(()=>appendBlock(l,b1,[event(b1)]),/Duplicate/);});
test("canonical linkage and tampered policy or stored credit",()=>{const b=block(0),l=appendBlock(emptyLedger(identity),b,[event(b)]);assert.throws(()=>appendBlock(l,block(2),[]));assert.throws(()=>validateLedger(l,identityOf(31337,registrar,{...policy,renewal:30})));const bad=structuredClone(l);bad.blocks[0].events[0].points=999;assert.throws(()=>validateLedger(bad,identity));assert.deepEqual(validateLedger(l,identity),l);});
test("reorg during scan, RPC failure and history limit reject",async()=>{const a=fixture();a.drift();await assert.rejects(reconcile(emptyLedger(identity),identity,a.source));const f=fixture();f.fail();await assert.rejects(reconcile(emptyLedger(identity),identity,f.source));const short=identityOf(31337,registrar,{...policy,maxBlocks:2});await assert.rejects(reconcile(emptyLedger(short),short,fixture().source),/limit/);});
test("atomic persistence, exclusive writer, stale and behind snapshot rejection",async()=>{const dir=await mkdtemp(join(tmpdir(),"points-test-"));try{const f=fixture();await syncStore({dir,identity,source:f.source,now:()=>1000});const path=join(dir,"ledger.json"),before=await readFile(path,"utf8");assert.equal((await localSnapshot(alice,{dir,identity,source:f.source,now:()=>1000})).points,"125");await assert.rejects(localSnapshot(alice,{dir,identity,source:f.source,now:()=>62000}),/not refreshed/);await writeFile(join(dir,"sync.lock"),"held");await assert.rejects(syncStore({dir,identity,source:f.source}),{code:"EEXIST"});await rm(join(dir,"sync.lock"));f.extend();await assert.rejects(localSnapshot(alice,{dir,identity,source:f.source,now:()=>1000}),/behind/);f.fail();await assert.rejects(syncStore({dir,identity,source:f.source}));assert.equal(await readFile(path,"utf8"),before);}finally{await rm(dir,{recursive:true,force:true});}});
test("dashboard rejects orphaned tip before resync",async()=>{const dir=await mkdtemp(join(tmpdir(),"points-reorg-"));try{const f=fixture();await syncStore({dir,identity,source:f.source});f.fork();await assert.rejects(localSnapshot(alice,{dir,identity,source:f.source}),/reorganized/);await syncStore({dir,identity,source:f.source});assert.equal((await localSnapshot(bob,{dir,identity,source:f.source})).points,"25");}finally{await rm(dir,{recursive:true,force:true});}});
test("RPC adapter refuses writes and wrong chain",async()=>{await assert.rejects(localRpc("eth_sendTransaction",[]),/Read-only/);const source=createSource(registrar,async(method)=>method==="eth_chainId"?"0x13882":"anvil");await assert.rejects(source.guard(),/isolated/);});

test("anti-farming: registration once per name, renewal cooldown survives transfer, daily caps",()=>{
 const p=identityOf(31337,registrar,{...policy,registrationDailyCap:1,renewalDailyCap:1});
 const l=emptyLedger(p),b0=block(0),b1=block(1),b2=block(2),b3=block(3),b4=block(4);
 appendBlock(l,b0,[event(b0)]);
 appendBlock(l,b1,[event(b1,"Registered",bob,101)]);
 appendBlock(l,b2,[{...event(b2,"Registered",alice,102),node:hash(43)}]);
 appendBlock(l,b3,[event(b3,"Renewed",alice,103)]);
 appendBlock(l,b4,[event(b4,"Renewed",bob,104)]);
 assert.equal(dashboard(l,alice).points,"125");assert.equal(dashboard(l,bob).points,"0");
 assert.equal(l.blocks[1].events[0].reason,"repeat-registration");
 assert.equal(l.blocks[2].events[0].reason,"daily-cap");
 assert.equal(l.blocks[4].events[0].reason,"renewal-cooldown");
 assert.deepEqual(validateLedger(l,p),l);
});
test("anti-farming policy recomputes eligibility after a reorg",async()=>{
 const f=fixture();let l=await reconcile(emptyLedger(identity),identity,f.source);
 assert.equal(dashboard(l,alice).points,"125");f.fork();l=await reconcile(l,identity,f.source);
 assert.equal(dashboard(l,alice).points,"100");assert.equal(dashboard(l,bob).points,"25");
});
