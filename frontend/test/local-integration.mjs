import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Interface,Contract,JsonRpcProvider,randomBytes,hexlify,ZeroAddress} from "ethers";
import {ABI} from "../src/abi.mjs";
import {LOCAL_RPC,LOCAL_CHAIN,YEAR} from "../src/core.mjs";
const artifact=JSON.parse(await readFile(new URL("../../out/LiddeRegistrar.sol/LiddeRegistrar.json",import.meta.url)));
const canonical=new Interface(artifact.abi), frontend=new Interface(ABI);
for(const item of frontend.fragments){
  if(item.type==="function"){const actual=canonical.getFunction(item.format("sighash"));assert.ok(actual);assert.equal(actual.stateMutability,item.stateMutability);assert.deepEqual(actual.outputs.map(x=>x.format("sighash")),item.outputs.map(x=>x.format("sighash")));}
  if(item.type==="event"){const actual=canonical.getEvent(item.format("sighash"));assert.ok(actual);assert.deepEqual(actual.inputs.map(x=>Boolean(x.indexed)),item.inputs.map(x=>Boolean(x.indexed)));}
}
const p=new JsonRpcProvider(LOCAL_RPC,Number(LOCAL_CHAIN),{staticNetwork:true,cacheTimeout:-1});
assert.equal(BigInt(await p.send("eth_chainId",[])),LOCAL_CHAIN);
assert.match(await p.send("web3_clientVersion",[]),/anvil/i);
const {registrar}=JSON.parse(await readFile(new URL("../local-config.json",import.meta.url)));
const signer=await p.getSigner(0), other=await p.getSigner(1), account=await signer.getAddress();
const c=new Contract(registrar,ABI,signer);assert.ok(await c.namespaceActive());assert.ok(await c.available("alice"));assert.equal(await c.available("admin"),false);
const secret=hexlify(randomBytes(32)), commitment=await c.makeCommitment("alice",account,YEAR,secret);
await (await c.commit(commitment)).wait();
await assert.rejects(c.register.staticCall("alice",YEAR,secret));
await p.send("evm_increaseTime",[60]);await p.send("evm_mine",[]);
await (await c.register("alice",YEAR,secret)).wait();
const node=await c.nodeFor("alice");assert.equal(await c.ownerOf(node),account);
assert.equal(await c.addr(node),account);assert.equal((await c.quote("alice",YEAR)).amount,10n**18n);
await (await c.setReverse("alice")).wait();assert.equal(await c.reverseName(account),"alice.very");
await (await c.setText(node,"url","https://example.invalid")).wait();assert.equal(await c.text(node,"url"),"https://example.invalid");
await (await c.setContenthash(node,"0x1234")).wait();assert.equal(await c.contenthash(node),"0x1234");
await (await c.renew("alice",YEAR)).wait();
await assert.rejects(c.connect(other).setAddr.staticCall(node,await other.getAddress()));
await (await c.transfer(node,await other.getAddress())).wait();
assert.equal(await c.ownerOf(node),await other.getAddress());assert.equal(await c.addr(node),ZeroAddress);
assert.equal(await c.reverseName(account),"");assert.equal(await c.text(node,"url"),"");
console.log("ABI compatibility and local registration, renewal, records, reverse resolution, transfer verified.");
await p.destroy();
