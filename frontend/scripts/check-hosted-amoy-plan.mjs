// Offline compiler and constructor verification for the embedded, previously reviewed plan.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {getCreateAddress,ContractFactory,Interface,ZeroHash} from "ethers";
import {plan} from "../amoy-approval/plan.mjs";
const readArtifact=async name=>JSON.parse(await readFile(new URL("../../out/"+name+".sol/"+name+".json",import.meta.url)));
const registry=await readArtifact("LiddeRegistry"),registrar=await readArtifact("LiddeRegistrar");
assert.equal(plan.registry,getCreateAddress({from:plan.from,nonce:plan.nonce}));
assert.equal(plan.registrar,getCreateAddress({from:plan.from,nonce:plan.nonce+1}));
const r=await new ContractFactory(registry.abi,registry.bytecode.object).getDeployTransaction(plan.from);
const e=await new ContractFactory(registrar.abi,registrar.bytecode.object).getDeployTransaction(plan.registry);
assert.equal(plan.steps[0].data,r.data);
assert.equal(plan.steps[1].data,e.data);
assert.equal(plan.checks.owner,new Interface(registry.abi).encodeFunctionData("owner",[ZeroHash]));
assert.equal(plan.checks.registry,new Interface(registrar.abi).encodeFunctionData("registry",[]));
assert.equal(plan.checks.policy,new Interface(registrar.abi).encodeFunctionData("policyAdmin",[]));
console.log("Hosted Amoy plan exactly matches rebuilt contracts and reviewed constructor arguments.");
