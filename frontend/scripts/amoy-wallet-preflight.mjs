// Read-only network checks and unsigned plan generation. No keys, signer, or broadcast.
import {getAddress,formatEther,formatUnits,parseUnits,getCreateAddress} from "ethers";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {execFileSync} from "node:child_process";
const wallet=getAddress((process.argv[2]||"").toLowerCase());
const endpoints=["https://polygon-amoy-bor-rpc.publicnode.com","https://polygon-amoy.drpc.org"];
const dir=new URL("../../deployment/output/",import.meta.url);
const allowed=new Set(["eth_chainId","eth_getBlockByNumber","eth_getBalance","eth_getTransactionCount","eth_gasPrice","eth_maxPriorityFeePerGas","eth_getCode"]);
const qty=x=>{if(typeof x!=="string"||!/^0x[0-9a-f]+$/i.test(x))throw Error("Invalid RPC quantity");return BigInt(x);};
async function rpc(url,method,params=[]){
 if(!allowed.has(method))throw Error("Write forbidden");
 const r=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(12000),redirect:"error"});
 if(!r.ok)throw Error("HTTP "+r.status);const j=await r.json();if(j.id!==1||j.error||j.result==null)throw Error("Invalid RPC response");return j.result;
}
async function snapshot(url){
 if(qty(await rpc(url,"eth_chainId"))!==80002n)throw Error("Wrong network");
 const b=await rpc(url,"eth_getBlockByNumber",["latest",false]);const tag=b.number;
 if(!/^0x[0-9a-f]{64}$/i.test(b.hash)||Math.abs(Date.now()/1000-Number(qty(b.timestamp)))>300)throw Error("Stale or invalid block");
 const [balance,nonce,pending,price,code]=await Promise.all([rpc(url,"eth_getBalance",[wallet,tag]),rpc(url,"eth_getTransactionCount",[wallet,tag]),rpc(url,"eth_getTransactionCount",[wallet,"pending"]),rpc(url,"eth_gasPrice"),rpc(url,"eth_getCode",[wallet,tag])]);
 if(code!=="0x")throw Error("Deployer must be a plain EOA");
 if(qty(nonce)!==qty(pending))throw Error("Pending transactions; wait before planning");
 const pinned=await rpc(url,"eth_getBlockByNumber",[tag,false]);if(pinned.hash!==b.hash)throw Error("Block changed");
 return {url,chainId:80002,block:tag,blockHash:b.hash,balanceWei:qty(balance).toString(),nonce:Number(qty(nonce)),gasPriceWei:qty(price).toString(),blockGasLimit:qty(b.gasLimit).toString()};
}
const results=await Promise.allSettled(endpoints.map(snapshot));
const evidence=results.map((r,i)=>r.status==="fulfilled"?{ok:true,...r.value}:{ok:false,url:endpoints[i],error:String(r.reason?.message).slice(0,180)});
const ok=evidence.filter(x=>x.ok);
await mkdir(dir,{recursive:true});
const report={wallet,chainId:80002,checkedAt:new Date().toISOString(),evidence,publicBroadcast:false,planReady:false};
if(ok.length){
 const first=ok[0];report.balancePOL=formatEther(first.balanceWei);report.nonce=first.nonce;report.gasPriceGwei=formatUnits(first.gasPriceWei,9);
 if(ok.some(x=>x.nonce!==first.nonce||x.balanceWei!==first.balanceWei))report.blocker="RPC snapshots disagree; refresh before planning";
 else {
  const price=ok.reduce((v,x)=>BigInt(x.gasPriceWei)>v?BigInt(x.gasPriceWei):v,0n);
  const fee=price*2n>parseUnits("30",9)?price*2n:parseUnits("30",9);
  if(fee>parseUnits("1000",9))throw Error("Unusually high fee; manual review required");
  execFileSync(process.execPath,["scripts/plan-amoy.mjs",wallet,String(first.nonce),formatUnits(fee,9)],{stdio:"inherit"});
  execFileSync(process.execPath,["scripts/check-amoy-plan.mjs"],{stdio:"inherit"});
  const p=JSON.parse(await readFile(new URL("amoy-plan.json",dir)));
  const two=p.steps.slice(0,2).reduce((s,x)=>s+BigInt(x.gasLimit)*BigInt(x.maxFeePerGas),0n);
  const full=BigInt(p.feeBudgetWei);
  report.planReady=true;report.registry=p.registry;report.registrar=p.registrar;report.feeCapGwei=formatUnits(fee,9);report.firstTwoBudgetPOL=formatEther(two);report.bootstrapBudgetPOL=formatEther(full);report.fundedForFirstTwo=BigInt(first.balanceWei)>=two;report.fundedForBootstrap=BigInt(first.balanceWei)>=full;report.independentEndpoints=ok.length;
  report.warning="Unsigned review only. Recheck chain, wallet, nonce, fee and balance immediately before each manual wallet approval. No deployment performed.";
 }
}else report.blocker="Public RPC checks unavailable; confirm balance in MetaMask and retry.";
await writeFile(new URL("amoy-wallet-preflight.json",dir),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));
