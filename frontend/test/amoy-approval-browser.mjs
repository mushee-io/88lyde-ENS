import {chromium} from "playwright";import assert from "node:assert/strict";import http from "node:http";import {readFile} from "node:fs/promises";
const hosted=process.argv.includes("--hosted");
const root=new URL(hosted?"../hosting-dist/amoy/":"../../deployment/output/approval-page/",import.meta.url);
const {plan}=await import(new URL("plan.mjs",root));
const config=JSON.parse(await readFile(hosted?new URL("../../vercel.json",import.meta.url):new URL("vercel.json",root))),headers=Object.fromEntries(config.headers[0].headers.map(x=>[x.key,x.value])),types={"index.html":"text/html","style.css":"text/css","app.mjs":"text/javascript","plan.mjs":"text/javascript"};
const server=http.createServer(async(req,res)=>{let f=req.url==="/"?"index.html":req.url.slice(1);if(hosted){if(["/","/styles.css","/app.mjs","/wallet.mjs"].includes(req.url)){const base=req.url==="/"?"index.html":req.url.slice(1);const type=base.endsWith(".css")?"text/css":base.endsWith(".mjs")?"text/javascript":"text/html";res.writeHead(200,{...headers,"Content-Type":type});res.end(await readFile(new URL("../"+base,root)));return;}if(req.url==="/amoy"||req.url==="/amoy/")f="index.html";else if(req.url.startsWith("/amoy/"))f=req.url.slice(6);else{res.writeHead(404).end();return;}}if(!Object.hasOwn(types,f)){res.writeHead(404).end();return;}res.writeHead(200,{...headers,"Content-Type":types[f]});res.end(await readFile(new URL(f,root)));});await new Promise(r=>server.listen(0,"127.0.0.1",r));
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.addInitScript(({plan})=>{
  let chain="0x1",count=plan.nonce,account=plan.from,price=1n,reject=false;const submitted=[],receipts=new Map();const q=n=>"0x"+BigInt(n).toString(16),hash=i=>"0x"+String(i+1).padStart(64,"0"),encode=a=>"0x"+a.slice(2).padStart(64,"0");
  window.switchChain=()=>chain="0x13882";window.setAccount=wrong=>account=wrong?"0x"+"11".repeat(20):plan.from;window.setNonce=wrong=>count=plan.nonce+(wrong?10:0);window.setPrice=high=>price=high?BigInt(plan.steps[0].maxFeePerGas)+1n:1n;window.rejectNext=()=>reject=true;window.sent=()=>submitted;
  window.ethereum={async request({method,params=[]}){const a=params[0];switch(method){
   case "eth_chainId":return chain;
   case "eth_requestAccounts":case "eth_accounts":return [account];
   case "eth_getTransactionCount":return q(count);
   case "eth_getBalance":return q(10n**18n);
   case "eth_gasPrice":return q(price);
   case "eth_estimateGas":return q(100000);
   case "eth_getCode":return [...receipts.values()].some(x=>x.contractAddress.toLowerCase()===a.toLowerCase())?"0x6000":"0x";
   case "eth_sendTransaction":{if(reject){reject=false;throw Object.assign(Error("rejected"),{code:4001});}const i=submitted.length,s=plan.steps[i];if(chain!=="0x13882"||a.data!==s.data||a.value!=="0x0"||a.from!==plan.from||a.nonce!==q(s.nonce)||a.chainId!=="0x13882"||"to" in a)throw Error("Unexpected simulated write");const h=hash(i);submitted.push({...a,hash:h,input:a.data,to:null});receipts.set(h,{transactionHash:h,status:"0x1",from:a.from,to:null,contractAddress:i===0?plan.registry:plan.registrar});count++;return h;}
   case "eth_getTransactionReceipt":return receipts.get(a)||null;
   case "eth_getTransactionByHash":return submitted.find(t=>t.hash===a)||null;
   case "eth_call":return encode(a.data===plan.checks.registry?plan.registry:plan.from);
   default:throw Error("Unexpected RPC "+method);
  }}};
 },{plan});
 const origin="http://127.0.0.1:"+server.address().port;
 await page.goto(origin);if(hosted){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok(await page.locator('a[href="/amoy/testing/"]').count());await page.goto(origin+"/amoy/");}
 await page.locator("#connect").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Switch MetaMask"));assert.ok(await page.locator("#first").isDisabled());assert.equal((await page.evaluate(()=>window.sent())).length,0);
 await page.evaluate(()=>{window.switchChain();window.setAccount(true);});await page.locator("#connect").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Select the funded"));assert.ok(await page.locator("#first").isDisabled());
 await page.evaluate(()=>{window.setAccount(false);window.setNonce(true);});await page.locator("#connect").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("nonce changed"));assert.ok(await page.locator("#first").isDisabled());
 await page.evaluate(()=>window.setNonce(false));await page.locator("#connect").click();await page.waitForFunction(()=>!document.querySelector("#first").disabled);assert.ok(await page.locator("#second").isDisabled());assert.equal((await page.evaluate(()=>window.sent())).length,0);
 await page.evaluate(()=>window.setPrice(true));await page.locator("#first").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("fee exceeds"));assert.equal((await page.evaluate(()=>window.sent())).length,0);
 await page.evaluate(()=>{window.setPrice(false);window.rejectNext();});await page.locator("#connect").click();await page.waitForFunction(()=>!document.querySelector("#first").disabled);await page.locator("#first").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("approval rejected"));assert.equal((await page.evaluate(()=>window.sent())).length,0);
 await page.locator("#connect").click();await page.waitForFunction(()=>!document.querySelector("#first").disabled);await page.locator("#first").click();await page.waitForFunction(()=>!document.querySelector("#second").disabled);assert.equal((await page.evaluate(()=>window.sent())).length,1);
 await page.locator("#second").click();await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Both deployments confirmed"));assert.equal((await page.evaluate(()=>window.sent())).length,2);assert.ok(await page.locator("#first").isDisabled());assert.ok(await page.locator("#second").isDisabled());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
 console.log("Mock wallet: wrong chain/account/nonce, excessive gas price and rejection blocked; exactly two explicit zero-value creation approvals; receipt and authority checks passed. No public writes.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
