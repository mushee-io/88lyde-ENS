import {plan} from "../frontend/amoy-approval/plan.mjs";
import {createHash} from "node:crypto";
const wallet=plan.from,knownHash="0xdfbd044cba7d39ae5138c6f83588ea453d256b31532a01b50b3e72218ba7b1ca";
const allowed=new Set(["eth_chainId","eth_getBlockByNumber","eth_getTransactionCount","eth_getBalance","eth_getCode","eth_getTransactionReceipt","eth_getTransactionByHash","eth_call"]);
const q=n=>"0x"+BigInt(n).toString(16),num=x=>x==null?null:Number(BigInt(x)),eq=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.toLowerCase()===b.toLowerCase(),hashData=s=>typeof s==="string"?createHash("sha256").update(s.toLowerCase()).digest("hex"):null;
const endpoints=["https://polygon-amoy-bor-rpc.publicnode.com","https://polygon-amoy.drpc.org","https://polygon-amoy-rpc.blockreq.com/v1/rpc/public"];
for(const endpoint of endpoints){
 let count=0;
 const rpc=async(method,params=[])=>{
  if(!allowed.has(method))throw Error("Forbidden RPC method");
  const id=++count;const response=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id,method,params}),signal:AbortSignal.timeout(9000),redirect:"error"});
  if(!response.ok)throw Error(method+" HTTP "+response.status);const j=await response.json();if(j.id!==id||j.error)throw Error(method+": "+JSON.stringify(j.error??"invalid response").slice(0,180));return j.result;
 };
 const report={endpoint,checkedAt:new Date().toISOString(),noBroadcast:true};
 try{
  report.chainId=num(await rpc("eth_chainId"));if(report.chainId!==80002)throw Error("Wrong chain");
  const block=await rpc("eth_getBlockByNumber",["latest",false]);report.block=num(block.number);report.blockHash=block.hash;const tag=block.number;
  report.latestNonce=num(await rpc("eth_getTransactionCount",[wallet,tag]));report.pendingNonce=num(await rpc("eth_getTransactionCount",[wallet,"pending"]));report.balanceWei=BigInt(await rpc("eth_getBalance",[wallet,tag])).toString();
  async function check(i,txHash){
   const expected=i===0?plan.registry:plan.registrar,s=plan.steps[i];
   const result={expected,hash:txHash,expectedNonce:s.nonce};
   const code=await rpc("eth_getCode",[expected,tag]);result.codeBytes=(code.length-2)/2;
   if(txHash){
    const receipt=await rpc("eth_getTransactionReceipt",[txHash]),tx=await rpc("eth_getTransactionByHash",[txHash]);
    result.receipt=receipt&&{status:receipt.status,from:receipt.from,to:receipt.to,contractAddress:receipt.contractAddress,transactionHash:receipt.transactionHash,blockNumber:num(receipt.blockNumber),gasUsed:num(receipt.gasUsed)};
    result.transaction=tx&&{hash:tx.hash,from:tx.from,to:tx.to,nonce:num(tx.nonce),value:tx.value,inputBytes:typeof tx.input==="string"?(tx.input.length-2)/2:null,inputSha256:hashData(tx.input),expectedInputSha256:hashData(s.data),inputMatches:eq(tx.input,s.data),type:tx.type,chainId:tx.chainId??null};
    result.matchesReviewed=!!(receipt&&tx&&BigInt(receipt.status)===1n&&eq(receipt.transactionHash,txHash)&&eq(tx.hash,txHash)&&eq(receipt.from,wallet)&&receipt.to===null&&eq(receipt.contractAddress,expected)&&eq(tx.from,wallet)&&tx.to===null&&num(tx.nonce)===s.nonce&&BigInt(tx.value)===0n&&eq(tx.input,s.data)&&result.codeBytes>0);
   }
   if(result.codeBytes>0){
    result.authority=[];
    for(const [data,expect] of i===0?[[plan.checks.owner,wallet]]:[[plan.checks.registry,plan.registry],[plan.checks.policy,wallet]]){
     try{const actual=await rpc("eth_call",[{to:expected,data},tag]);result.authority.push({expected:expect,actual:"0x"+actual.slice(-40),matches:eq("0x"+actual.slice(-40),expect)});}catch(e){result.authority.push({error:e.message});}
    }
   }
   return result;
  }
  report.registry=await check(0,knownHash);
  let registrarHash=null;
  if(report.latestNonce>1&&report.registry.receipt?.blockNumber!=null){
   try{
    let lo=Math.max(0,report.registry.receipt.blockNumber-1),hi=report.block;
    while(lo<hi){const mid=Math.floor((lo+hi)/2);const n=num(await rpc("eth_getTransactionCount",[wallet,q(mid)]));if(n>1)hi=mid;else lo=mid+1;}
    const containing=await rpc("eth_getBlockByNumber",[q(lo),true]);const match=containing.transactions.find(t=>eq(t.from,wallet)&&num(t.nonce)===1);registrarHash=match?.hash??null;report.registrarNonceBlock=lo;
   }catch(e){report.registrarSearchError=e.message;}
  }
  report.registrar=await check(1,registrarHash);report.ok=true;
 }catch(e){report.ok=false;report.error=e.message;}
 console.log("AMOY_READ_ONLY_RECEIPTS "+JSON.stringify(report));
}
