import {readFile,writeFile,mkdir,open,rename,unlink} from "node:fs/promises";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {identityOf,emptyLedger,validateLedger,reconcile,dashboard} from "./ledger.mjs";
import {createSource} from "./source.mjs";
import {fileURLToPath} from "node:url";
export const DEFAULT_DIR=fileURLToPath(new URL("../points-data/",import.meta.url));
export async function localIdentity(){
 const {registrar}=JSON.parse(await readFile(new URL("../local-config.json",import.meta.url)));
 const policy=JSON.parse(await readFile(new URL("../../points/policy.json",import.meta.url)));
 return identityOf(31337,registrar,policy);
}
async function load(dir,identity){
 try{return validateLedger(JSON.parse(await readFile(join(dir,"ledger.json"),"utf8")),identity);}
 catch(e){if(e.code==="ENOENT")return emptyLedger(identity);throw e;}
}
export async function syncStore({dir=DEFAULT_DIR,identity,source,now=Date.now}){
 await mkdir(dir,{recursive:true,mode:0o700});
 const lockPath=join(dir,"sync.lock"),lock=await open(lockPath,"wx",0o600);
 const temp=join(dir,"ledger."+randomUUID()+".tmp");
 try{
  await source.guard();
  const next=await reconcile(await load(dir,identity),identity,source,now);
  await source.guard();
  await writeFile(temp,JSON.stringify(next)+"\n",{mode:0o600,flag:"wx"});
  await rename(temp,join(dir,"ledger.json"));
  return next;
 }finally{await unlink(temp).catch(()=>{});await lock.close();await unlink(lockPath);}
}
export async function localSnapshot(account,{dir=DEFAULT_DIR,identity,source,now=Date.now,maxAgeMs=60000}={}){
 identity??=await localIdentity();source??=createSource(identity.registrar);
 await source.guard();
 const ledger=await load(dir,identity);
 if(ledger.syncedAt===null||now()-ledger.syncedAt>maxAgeMs||ledger.syncedAt>now()+1000)throw Error("Points index not refreshed");
 const tip=ledger.blocks.at(-1),head=await source.head();
 if((tip?.number??-1)!==Math.max(-1,head.number-identity.policy.confirmations))throw Error("Points index behind; refresh");
 if(tip&&(await source.block(tip.number)).hash.toLowerCase()!==tip.hash)throw Error("Points index reorganized; refresh");
 const final=await source.head();
 if(final.hash!==head.hash||final.number!==head.number)throw Error("Chain changed; refresh");
 return dashboard(ledger,account);
}
