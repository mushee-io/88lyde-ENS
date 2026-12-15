// Offline plan only: no provider, signer, key, RPC, verification submission or broadcast.
import {readFile,readdir,mkdir,writeFile} from "node:fs/promises";
import {getAddress,getCreateAddress,ContractFactory,Interface,ZeroHash,id,keccak256,AbiCoder,parseUnits,formatEther} from "ethers";
const out=new URL("../../deployment/output/",import.meta.url);
const cfg=JSON.parse(await readFile(new URL("../../deployment/amoy.json",import.meta.url)));
if(cfg.chainId!==80002 || cfg.broadcastEnabled!==false || cfg.paymentsEnabled!==false)throw Error("Amoy policy invalid");
const [raw,nonceRaw,feeRaw]=process.argv.slice(2);
if(!raw||!/^\d+$/.test(nonceRaw??"")||!/^\d+(\.\d{1,9})?$/.test(feeRaw??""))throw Error("Usage: node scripts/plan-amoy.mjs DEPLOYER_ADDRESS NONCE MAX_FEE_GWEI");
const from=getAddress(raw),nonce=Number(nonceRaw),fee=parseUnits(feeRaw,"gwei");
if(from==="0x0000000000000000000000000000000000000000"||!Number.isSafeInteger(nonce)||nonce<0||nonce>Number.MAX_SAFE_INTEGER-4||fee<=0n)throw Error("Invalid address, nonce or fee");
async function artifact(name){return JSON.parse(await readFile(new URL("../../out/"+name+".sol/"+name+".json",import.meta.url)));}
const reg=await artifact("LiddeRegistry"), ens=await artifact("LiddeRegistrar");
const registry=getCreateAddress({from,nonce}),registrar=getCreateAddress({from,nonce:nonce+1});
const ri=new Interface(reg.abi),ei=new Interface(ens.abi);
const tx1=await new ContractFactory(reg.abi,reg.bytecode.object).getDeployTransaction(from);
const tx2=await new ContractFactory(ens.abi,ens.bytecode.object).getDeployTransaction(registry);
const rawSteps=[
 {name:"LiddeRegistry",to:null,data:tx1.data},
 {name:"LiddeRegistrar",to:null,data:tx2.data},
 {name:"Delegate .very root",to:registry,data:ri.encodeFunctionData("setSubnodeOwner",[ZeroHash,id("very"),registrar])},
 {name:"Activate registrar",to:registrar,data:ei.encodeFunctionData("activate",[])}
];
const gas=JSON.parse(await readFile(new URL("local-gas.json",out)));
if(gas.chainId!==31337||gas.broadcastPublic!==false||gas.steps.length!==4||gas.artifactHashes?.registry!==keccak256(reg.bytecode.object)||gas.artifactHashes?.registrar!==keccak256(ens.bytecode.object))throw Error("Local gas report required");
const steps=rawSteps.map((x,i)=>{
 if(gas.steps[i].name!==x.name)throw Error("Gas step mismatch");
 const estimated=BigInt(gas.steps[i].estimate), used=BigInt(gas.steps[i].used);
 if(estimated<=0n||used<=0n||estimated>30000000n||used>30000000n)throw Error("Invalid local gas measurement");
 const limit=((estimated>used?estimated:used)*150n+99n)/100n;
 return {...x,from,chainId:80002,nonce:nonce+i,value:"0",gasLimit:limit.toString(),maxFeePerGas:fee.toString()};
});
const budget=steps.reduce((a,x)=>a+BigInt(x.gasLimit)*fee,0n);
const verification=[
 {name:"src/LiddeRegistry.sol:LiddeRegistry",address:registry,constructorArgs:AbiCoder.defaultAbiCoder().encode(["address"],[from]),creationBytecodeHash:keccak256(reg.bytecode.object)},
 {name:"src/LiddeRegistrar.sol:LiddeRegistrar",address:registrar,constructorArgs:AbiCoder.defaultAbiCoder().encode(["address"],[registry]),creationBytecodeHash:keccak256(ens.bytecode.object)}
];
const infoDir=new URL("../../out/build-info/",import.meta.url);
const infoFiles=(await readdir(infoDir)).filter(x=>x.endsWith(".json")).sort();
const inputs=[];
for(const f of infoFiles){
 const info=JSON.parse(await readFile(new URL(f,infoDir)));
 if(!info.input?.sources||!info.input?.settings)continue;
 const sources=info.input.sources;
 if(sources["src/LiddeRegistry.sol"]&&sources["src/LiddeRegistrar.sol"])inputs.push({file:f,input:info.input,solcVersion:info.solcVersion??info.solcLongVersion??"unknown"});
}
if(inputs.length!==1)throw Error("Run forge clean && forge build --build-info; expected one compiler input containing both contracts");
await mkdir(out,{recursive:true});
await writeFile(new URL("standard-input.json",out),JSON.stringify(inputs[0].input,null,2)+"\n");
const plan={status:"UNSIGNED_REVIEW_ONLY",broadcastEnabled:false,paymentCollection:false,chainId:80002,from,nonce,registry,registrar,steps,feeBudgetWei:budget.toString(),illustrativeBudgetPOL:formatEther(budget),verification,compiler:{version:inputs[0].solcVersion,settings:inputs[0].input.settings},warnings:["Addresses depend on unchanged nonce and exact artifacts. Local gas is not an Amoy estimate. Fee cap is operator supplied. No priority fee or signature is prepared. Recheck all inputs before future authorization."]};
await writeFile(new URL("amoy-plan.json",out),JSON.stringify(plan,null,2)+"\n");
console.log("UNSIGNED REVIEW ONLY; illustrative 50% padded gas budget:",plan.illustrativeBudgetPOL,"test POL; no network access");
