import {readFile,writeFile} from "node:fs/promises";
import {JsonRpcProvider,ContractFactory,ZeroHash,id} from "ethers";
import {LOCAL_RPC,LOCAL_CHAIN} from "../src/core.mjs";
const p=new JsonRpcProvider(LOCAL_RPC,Number(LOCAL_CHAIN),{staticNetwork:true});
if(BigInt(await p.send("eth_chainId",[]))!==LOCAL_CHAIN || !String(await p.send("web3_clientVersion",[])).toLowerCase().includes("anvil"))throw Error("Only local Anvil chain 31337 is allowed.");
const signer=await p.getSigner(0);
async function deploy(name,args){
 const artifact=JSON.parse(await readFile(new URL("../../out/"+name+".sol/"+name+".json",import.meta.url)));
 const c=await new ContractFactory(artifact.abi,artifact.bytecode.object,signer).deploy(...args);
 await c.waitForDeployment();return c;
}
const registry=await deploy("LiddeRegistry",[await signer.getAddress()]);
const registrar=await deploy("LiddeRegistrar",[await registry.getAddress()]);
await (await registry.setSubnodeOwner(ZeroHash,id("very"),await registrar.getAddress())).wait();
await (await registrar.activate()).wait();
if(!await registrar.namespaceActive())throw Error("Local namespace inactive.");
await writeFile(new URL("../local-config.json",import.meta.url),JSON.stringify({registrar:await registrar.getAddress()},null,2)+"\n");
console.log("Ephemeral local registrar prepared:",await registrar.getAddress());
await p.destroy();
