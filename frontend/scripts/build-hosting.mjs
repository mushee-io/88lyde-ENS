// Host the existing read-only release and an explicitly isolated Amoy review page.
import "./build-release.mjs";
import {rm,mkdir,copyFile,readdir,readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";

const out=new URL("../hosting-dist/",import.meta.url);
const release=new URL("../release-dist/",import.meta.url);
const source=new URL("../amoy-approval/",import.meta.url);
const planBytes=await readFile(new URL("plan.mjs",source));
// Pin the exact reviewed wallet plan from Actions run 50750895576; no runtime generation.
const gitBlobHash=createHash("sha1").update("blob "+planBytes.length+"\0").update(planBytes).digest("hex");
assert.equal(gitBlobHash,"370d1bb3ff222a96529f97d1d1b2f7a55d8e4929","Reviewed plan hash mismatch");
const {plan}=await import("../amoy-approval/plan.mjs");
assert.equal(plan.chainId,80002);
assert.equal(plan.from,"0xB2b3c1bc6de1b0d812F6b574549DFa1C092C5942");
assert.equal(plan.steps.length,2);
for(const [i,s] of plan.steps.entries()){
 assert.equal(s.name,["LiddeRegistry","LiddeRegistrar"][i]);
 assert.equal(s.chainId,80002);assert.equal(s.from,plan.from);
 assert.equal(s.to,null);assert.equal(s.value,"0");assert.equal(s.nonce,plan.nonce+i);
 assert.match(s.data,/^0x[0-9a-f]+$/i);
 assert.ok(BigInt(s.gasLimit)>0n&&BigInt(s.maxFeePerGas)>0n);
}

await rm(out,{recursive:true,force:true});await mkdir(new URL("amoy/",out),{recursive:true});
const original=["app.mjs","index.html","styles.css","wallet.mjs"];
for(const f of original)await copyFile(new URL(f,release),new URL(f,out));
const html=await readFile(new URL("index.html",out),"utf8");
const anchor='<a href="#status">Status</a>';
assert.ok(html.includes(anchor));
await writeFile(new URL("index.html",out),html.replace(anchor,anchor+'<a href="/amoy/testing/">Amoy testnet</a>'));
const testnet=["app.mjs","index.html","plan.mjs","style.css"];
for(const f of testnet)await copyFile(new URL(f,source),new URL("amoy/"+f,out));
// Absolute asset paths work on both /amoy and /amoy/.
const page=await readFile(new URL("amoy/index.html",out),"utf8");
await writeFile(new URL("amoy/index.html",out),page.replace('href="style.css"','href="/amoy/style.css"').replace('src="app.mjs"','src="/amoy/app.mjs"').replace('<h1>Deploy Registry &amp; Registrar</h1>','<h1>Deploy Registry &amp; Registrar</h1>').replace('<main>','<main><p><a href="/amoy/testing/">Contracts already deployed? Continue to activation and registration testing.</a></p>'));
const testing=new URL("amoy/testing/",out);await mkdir(testing,{recursive:true});
for(const f of ["index.html","app.mjs","protocol.mjs","style.css"])await copyFile(new URL("../amoy-testing/"+f,import.meta.url),new URL(f,testing));
await copyFile(new URL("../node_modules/ethers/dist/ethers.min.js",import.meta.url),new URL("ethers.min.js",testing));
assert.deepEqual((await readdir(testing)).sort(),["app.mjs","ethers.min.js","index.html","protocol.mjs","style.css"]);
assert.deepEqual((await readdir(out)).sort(),["amoy",...original]);
assert.deepEqual((await readdir(new URL("amoy/",out))).sort(),[...testnet,"testing"]);
for(const f of original){
 const value=await readFile(new URL(f,out),"utf8");
 assert.ok(!/eth_send(?:Raw)?Transaction|personal_sign|eth_sign|127\.0\.0\.1:8545|local-config\.json|points-data|wallet_switchEthereumChain|wallet_addEthereumChain/.test(value),"Unexpected root write capability");
}
console.log("Hosted read-only root, isolated Amoy deployment review and verified Amoy QA interface; no mainnet write functionality.");
