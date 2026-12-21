// Keep the independent release artifact read-only; host only the approved Polygon Amoy QA UI.
import "./build-release.mjs";
import {rm,mkdir,copyFile,readdir,readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";

const out=new URL("../hosting-dist/",import.meta.url);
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

// A single static QA entry point at the root and both historical Amoy URLs.
// Absolute root assets and physical index files eliminate nested-route dependencies.
await rm(out,{recursive:true,force:true});
await mkdir(new URL("amoy/testing/",out),{recursive:true});
const qa=new URL("../amoy-testing/",import.meta.url);
for(const f of ["app.mjs","protocol.mjs","style.css"])await copyFile(new URL(f,qa),new URL(f,out));
await copyFile(new URL("plan.mjs",source),new URL("plan.mjs",out));
await copyFile(new URL("../node_modules/ethers/dist/ethers.min.js",import.meta.url),new URL("ethers.min.js",out));
const page=await readFile(new URL("index.html",qa),"utf8");
assert.ok(page.includes('data-release="amoy-hosting-v2"'));
assert.ok(page.includes('src="/app.mjs"')&&page.includes('href="/style.css"'));
for(const f of ["index.html","amoy/index.html","amoy/testing/index.html"])await writeFile(new URL(f,out),page);
const commit=process.env.VERCEL_GIT_COMMIT_SHA||process.env.GITHUB_SHA||null;
assert.ok(commit===null||/^[0-9a-f]{40}$/i.test(commit),"Invalid hosting source commit");
await writeFile(new URL("amoy-version.json",out),JSON.stringify({release:"amoy-hosting-v2",commit,chainId:80002,mainnetWrites:false,payments:false})+"\n");
assert.deepEqual((await readdir(out)).sort(),["amoy","amoy-version.json","app.mjs","ethers.min.js","index.html","plan.mjs","protocol.mjs","style.css"]);
for(const f of ["index.html","amoy/index.html","amoy/testing/index.html"])assert.equal(await readFile(new URL(f,out),"utf8"),page);
console.log("Amoy-only QA hosted at /, /amoy/ and /amoy/testing/; independent read-only release remains isolated. No mainnet or payment capability.");
