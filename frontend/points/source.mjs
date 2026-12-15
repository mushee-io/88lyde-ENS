import {Interface} from "ethers";
import {normalizeBlock} from "./ledger.mjs";
const ABI=new Interface(["event Registered(bytes32 indexed node,string label,address indexed registrant,uint256 expires)","event Renewed(bytes32 indexed node,address indexed registrant,uint256 expires)","function namespaceActive() view returns(bool)"]);
const topics=["Registered","Renewed"].map(n=>ABI.getEvent(n).topicHash);
const quantity=v=>{if(typeof v!=="string"||!/^0x[0-9a-f]+$/i.test(v))throw Error("Invalid RPC quantity");const n=Number(BigInt(v));if(!Number.isSafeInteger(n))throw Error("RPC quantity overflow");return n;};
const header=b=>normalizeBlock({number:quantity(b?.number),timestamp:quantity(b?.timestamp),hash:b?.hash,parentHash:b?.parentHash});
const ALLOWED=new Set(["eth_chainId","web3_clientVersion","eth_getBlockByNumber","eth_getLogs","eth_getCode","eth_call"]);
export async function localRpc(method,params=[]){
 if(!ALLOWED.has(method))throw Error("Read-only points RPC");
 const response=await fetch("http://127.0.0.1:8545",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(5000),redirect:"error"});
 if(!response.ok)throw Error("Local RPC unavailable");
 const j=await response.json();if(j.error||j.result==null)throw Error("Local RPC error");return j.result;
}
export function createSource(registrar,rpc=localRpc){
 return {
  async guard(){
   if(BigInt(await rpc("eth_chainId"))!==31337n||!/anvil/i.test(await rpc("web3_clientVersion")))throw Error("Expected isolated local Anvil 31337");
   if(await rpc("eth_getCode",[registrar,"latest"])==="0x")throw Error("Registrar missing");
   const data=await rpc("eth_call",[{to:registrar,data:ABI.encodeFunctionData("namespaceActive")},"latest"]);
   if(!ABI.decodeFunctionResult("namespaceActive",data)[0])throw Error("Registrar namespace inactive");
  },
  async head(){return header(await rpc("eth_getBlockByNumber",["latest",false]));},
  async block(n){return header(await rpc("eth_getBlockByNumber",["0x"+n.toString(16),false]));},
  async events(b){
   const logs=await rpc("eth_getLogs",[{address:registrar,blockHash:b.hash,topics:[topics]}]);
   if(!Array.isArray(logs))throw Error("Invalid logs");
   return logs.map(log=>{
    const parsed=ABI.parseLog({topics:log.topics,data:log.data});if(!parsed)throw Error("Unknown event");
    return {kind:parsed.name,account:parsed.args.registrant,node:parsed.args.node,expires:quantity("0x"+parsed.args.expires.toString(16)),address:log.address,blockHash:log.blockHash,blockNumber:quantity(log.blockNumber),transactionHash:log.transactionHash,transactionIndex:quantity(log.transactionIndex),logIndex:quantity(log.logIndex),removed:log.removed};
   });
  }
 };
}
