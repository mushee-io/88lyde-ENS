// No signer, private key, transaction submission, or explorer verification writes.
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {AbiCoder,keccak256} from "ethers";
import {pathToFileURL} from "node:url";
export const RPC="https://rpc.verylabs.io";
const ALLOWED=new Set(["eth_chainId","web3_clientVersion","eth_getBlockByNumber","eth_gasPrice","eth_maxPriorityFeePerGas","eth_feeHistory","eth_call","eth_estimateGas"]);
export async function readonlyRpc(method,params=[],transport=fetch){
 if(!ALLOWED.has(method))throw Error("Public RPC write prohibited");
 const res=await transport(RPC,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error("RPC HTTP "+res.status);
 const reader=res.body?.getReader();if(!reader)throw Error("Empty response");
 let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144)throw Error("RPC response too large");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const j=JSON.parse(Buffer.concat(chunks).toString("utf8"));if(j.error||j.id!==1||j.result==null)throw Error("RPC "+(j.error?.code??"invalid response"));return j.result;
}
const q=v=>{if(typeof v!=="string"||!/^0x[0-9a-f]+$/i.test(v))throw Error("Invalid quantity");return BigInt(v);};
const header=b=>({number:q(b.number).toString(),hash:b.hash,timestamp:q(b.timestamp).toString(),gasLimit:q(b.gasLimit).toString(),baseFeePerGas:b.baseFeePerGas==null?null:q(b.baseFeePerGas).toString()});
async function artifact(n){return JSON.parse(await readFile(new URL("../../out/"+n+".sol/"+n+".json",import.meta.url)));}
async function probe(){
 const report={checkedAt:new Date().toISOString(),mode:"READ_ONLY",broadcastPublic:false,chainVerified:false,checks:{},limitations:["No wallet, signer, funds or public transaction. Simulated execution does not establish deployment success, finality or namespace rights."]};
 async function check(name,fn){try{const result=await fn();report.checks[name]={ok:true,result};return result;}catch(e){report.checks[name]={ok:false,error:String(e.message).slice(0,200)};return null;}}
 const chain=await check("chainId",async()=>{const n=q(await readonlyRpc("eth_chainId"));if(n!==4613n)throw Error("Wrong chain");return Number(n);});
 report.chainVerified=chain===4613;
 if(report.chainVerified){
  const latest=await check("latestBlock",async()=>header(await readonlyRpc("eth_getBlockByNumber",["latest",false])));
  await check("clientVersion",()=>readonlyRpc("web3_clientVersion"));
  await check("gasPriceWei",async()=>q(await readonlyRpc("eth_gasPrice")).toString());
  await check("priorityFeeWei",async()=>q(await readonlyRpc("eth_maxPriorityFeePerGas")).toString());
  await check("feeHistory",()=>readonlyRpc("eth_feeHistory",["0x3","latest",[50]]));
  for(const tag of ["safe","finalized"])await check(tag+"Block",async()=>header(await readonlyRpc("eth_getBlockByNumber",[tag,false])));
  if(latest){
   const tag="0x"+BigInt(latest.number).toString(16);
   // Creation eth_call only: a returned runtime is discarded, not persisted.
   const root="0x1111111111111111111111111111111111111111",reg=await artifact("LiddeRegistry"),ens=await artifact("LiddeRegistrar");
   const args=AbiCoder.defaultAbiCoder().encode(["address"],[root]).slice(2);
   const tx={data:reg.bytecode.object+args,value:"0x0",gas:"0x"+(BigInt(latest.gasLimit)<8000000n?BigInt(latest.gasLimit):8000000n).toString(16)};
   await check("registryCreationSimulation",async()=>{const code=await readonlyRpc("eth_call",[tx,tag]);if(code.toLowerCase()!==reg.deployedBytecode.object.toLowerCase())throw Error("Unexpected registry runtime");return {runtimeHash:keccak256(code),bytes:(code.length-2)/2};});
   await check("registryGasEstimate",async()=>q(await readonlyRpc("eth_estimateGas",[tx,tag])).toString());
   // Optional state override: mock registry only returns constructor root-owner value.
   // This exercises registrar initcode, not real registry integration on VeryChain.
   const stub="0x2222222222222222222222222222222222222222";
   const mock="0x73"+root.slice(2)+"60005260206000f3";
   const etx={...tx,data:ens.bytecode.object+AbiCoder.defaultAbiCoder().encode(["address"],[stub]).slice(2)};
   await check("registrarConstructorWithMockOverride",async()=>{const code=await readonlyRpc("eth_call",[etx,tag,{[stub]:{code:mock}}]);if(!/^0x[0-9a-f]+$/i.test(code)||code.length!==ens.deployedBytecode.object.length)throw Error("Unexpected registrar runtime length");return {runtimeHash:keccak256(code),bytes:(code.length-2)/2,mockRegistry:true};});
   // Exact current contracts together in one disposable constructor simulation.
   // Test actors accept ownership only; this is not verification of production multisigs.
   await check("completeBootstrapSimulation",async()=>{
    const a=JSON.parse(await readFile(new URL("../../out/VeryBootstrapProbe.t.sol/VeryBootstrapProbe.json",import.meta.url)));
    const simulation={...tx,data:a.bytecode.object};
    const code=await readonlyRpc("eth_call",[simulation,tag]);
    if(code.toLowerCase()!==a.deployedBytecode.object.toLowerCase())throw Error("Bootstrap probe runtime mismatch");
    return {runtimeHash:keccak256(code),bytes:(code.length-2)/2,realRegistryAndRegistrar:true,governanceTestActors:true};
   });
   await check("pinnedBlockRecheck",async()=>{const b=header(await readonlyRpc("eth_getBlockByNumber",[tag,false]));if(b.hash!==latest.hash)throw Error("Block reorganized");return b.hash;});
  }
 }
 const dir=new URL("../../deployment/output/very/",import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL("rpc-probe.json",dir),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await probe();
