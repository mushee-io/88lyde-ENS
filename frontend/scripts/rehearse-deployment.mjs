import {readFile,mkdir,writeFile} from "node:fs/promises";
import {JsonRpcProvider,ContractFactory,Contract,ZeroHash,id,keccak256,getCreateAddress,AbiCoder} from "ethers";
import {LOCAL_RPC,LOCAL_CHAIN} from "../src/core.mjs";
const p=new JsonRpcProvider(LOCAL_RPC,Number(LOCAL_CHAIN),{staticNetwork:true,cacheTimeout:-1});
const out=new URL("../../deployment/output/",import.meta.url);
const steps=[];
async function guard(){
 if(BigInt(await p.send("eth_chainId",[]))!==LOCAL_CHAIN || !/anvil/i.test(await p.send("web3_clientVersion",[])))throw Error("Only isolated loopback Anvil 31337 is allowed");
}
async function artifact(name){return JSON.parse(await readFile(new URL("../../out/"+name+".sol/"+name+".json",import.meta.url)));}
try{
 await guard();
 const signer=await p.getSigner(0), from=await signer.getAddress();
 const startNonce=await p.getTransactionCount(from,"pending");
 async function execute(name,tx){
  await guard();
  const gas=await signer.estimateGas({...tx,value:0n});
  await guard();
  const receipt=await (await signer.sendTransaction({...tx,value:0n,gasLimit:(gas*130n+99n)/100n})).wait();
  if(receipt.status!==1)throw Error(name+" failed");
  steps.push({name,estimate:gas.toString(),used:receipt.gasUsed.toString(),localTx:receipt.hash});
  return receipt;
 }
 async function deploy(name,args){
  const a=await artifact(name), factory=new ContractFactory(a.abi,a.bytecode.object,signer);
  const predicted=getCreateAddress({from,nonce:await p.getTransactionCount(from,"pending")});
  const tx=await factory.getDeployTransaction(...args);
  const receipt=await execute(name,tx);
  if(receipt.contractAddress!==predicted)throw Error("CREATE address mismatch");
  return new Contract(predicted,a.abi,signer);
 }
 const registry=await deploy("LiddeRegistry",[from]), registrar=await deploy("LiddeRegistrar",[await registry.getAddress()]);
 const ra=await registrar.getAddress(), reg=await registry.getAddress();
 await execute("Delegate .very root",await registry.setSubnodeOwner.populateTransaction(ZeroHash,id("very"),ra));
 await execute("Activate registrar",await registrar.activate.populateTransaction());
 if(!await registrar.namespaceActive() || await registrar.policyAdmin()!==from || await registry.owner(ZeroHash)!==from || await registry.owner(await registrar.root())!==ra)throw Error("Post-deployment authority check failed");
 if(await registrar.available("admin") || !await registrar.available("alice"))throw Error("Reserved policy mismatch");
 const artifactHashes={registry:keccak256((await artifact("LiddeRegistry")).bytecode.object),registrar:keccak256((await artifact("LiddeRegistrar")).bytecode.object)};
 const report={artifactHashes,mode:"local-rehearsal",chainId:31337,broadcastPublic:false,from,startNonce,registry:reg,registrar:ra,steps,gasUsed:steps.reduce((a,x)=>a+BigInt(x.used),0n).toString(),estimatedGas:steps.reduce((a,x)=>a+BigInt(x.estimate),0n).toString(),runtimeHashes:{registry:keccak256(await p.getCode(reg)),registrar:keccak256(await p.getCode(ra))}};
 await mkdir(out,{recursive:true});
 await writeFile(new URL("local-gas.json",out),JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));
}finally{await p.destroy();}
