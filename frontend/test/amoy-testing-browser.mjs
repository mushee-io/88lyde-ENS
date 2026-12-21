import {chromium} from "playwright";
import assert from "node:assert/strict";
import http from "node:http";import {readFile} from "node:fs/promises";
import {plan} from "../amoy-approval/plan.mjs";
const base=new URL("../hosting-dist/",import.meta.url),config=JSON.parse(await readFile(new URL("../../vercel.json",import.meta.url))),headers=Object.fromEntries(config.headers[0].headers.map(x=>[x.key,x.value]));
const files=new Set(["index.html","app.mjs","protocol.mjs","ethers.min.js","plan.mjs","style.css","amoy-version.json","amoy/index.html","amoy/testing/index.html"]);
const mappings=new Map(config.rewrites.map(r=>[r.source,r.destination]));
const server=http.createServer(async(req,res)=>{const path=new URL(req.url,"http://localhost").pathname;let f=path==="/"?"index.html":(mappings.get(path)??path).slice(1);if(!files.has(f)){res.writeHead(404).end();return;}const type=f.endsWith("html")?"text/html":f.endsWith("css")?"text/css":f.endsWith("json")?"application/json":"text/javascript";res.writeHead(200,{...headers,"Content-Type":type});res.end(await readFile(new URL(f,base)));});await new Promise(r=>server.listen(0,"127.0.0.1",r));
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.addInitScript(({plan})=>{
  let chain="0x1",account=plan.from,nonce=2,now=1000000n,delegated=false,active=false,owner=null,record=null,expires=0n,primary="",commitment=null,commitAt=0n,reject=false;
  const seen=[],txs=new Map(),receipts=new Map();
  const h=["0xdfbd044cba7d39ae5138c6f83588ea453d256b31532a01b50b3e72218ba7b1ca","0x19a81f3d165e1d1ab0844fdcaa1b342a06a469996dd5995fb614bd3927dad884"];
  const eq=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase(),q=n=>"0x"+BigInt(n).toString(16);
  for(let i=0;i<2;i++){const address=i===0?plan.registry:plan.registrar;txs.set(h[i],{hash:h[i],from:plan.from,to:null,nonce:q(i),value:"0x0",input:plan.steps[i].data,chainId:"0x13882"});receipts.set(h[i],{transactionHash:h[i],status:"0x1",from:plan.from,to:null,contractAddress:address});}
  window.switchChain=()=>chain="0x13882";window.wrongAccount=()=>account="0x"+"11".repeat(20);window.rightAccount=()=>account=plan.from;window.advance=()=>now+=61n;window.sent=()=>seen;window.rejectNext=()=>reject=true;
  window.ethereum={isMetaMask:true,async request({method,params=[]}){
   const a=params[0],p=await import("/protocol.mjs"),e=await import("/ethers.min.js"),zero=p.ZERO;
   switch(method){
    case "eth_chainId":return chain;
    case "eth_requestAccounts":case "eth_accounts":return [account];
    case "eth_getTransactionCount":return q(nonce);
    case "eth_getBalance":return q(500n*10n**18n);
    case "eth_gasPrice":return q(1000000000);
    case "eth_estimateGas":return q(100000);
    case "eth_getCode":return eq(a,plan.registry)||eq(a,plan.registrar)?"0x6000":"0x";
    case "eth_getBlockByNumber":return {timestamp:q(now)};
    case "eth_getTransactionReceipt":return receipts.get(a)??null;
    case "eth_getTransactionByHash":return txs.get(a)??null;
    case "eth_call":{
     const intf=eq(a.to,plan.registry)?p.ri:p.ei,parsed=intf.parseTransaction({data:a.data});let out;
     switch(parsed.name){
      case "owner":out=[eq(parsed.args[0],e.ZeroHash)?plan.from:delegated?plan.registrar:zero];break;
      case "registry":out=[plan.registry];break;case "policyAdmin":out=[plan.from];break;case "root":out=[p.ROOT];break;
      case "activated":case "namespaceActive":out=[active];break;
      case "nodeFor":out=[e.id(parsed.args[0])];break;case "available":out=[!owner];break;
      case "ownerOf":out=[owner??zero];break;case "addr":out=[record??zero];break;
      case "leases":out=[owner??zero,expires,record??zero];break;
      case "reverseName":out=[primary];break;
      case "makeCommitment":out=[e.id(parsed.args[0]+parsed.args[3])];break;
      case "commitments":out=[commitAt,commitment!==null&&eq(parsed.args[1],commitment)];break;
      default:throw Error("Unrecognized read "+parsed.name);
     }return intf.encodeFunctionResult(parsed.name,out);
    }
    case "eth_sendTransaction":{
     if(reject){reject=false;throw Object.assign(Error("declined"),{code:4001});}
     const intf=eq(a.to,plan.registry)?p.ri:p.ei,x=intf.parseTransaction({data:a.data});
     if(chain!=="0x13882"||!eq(a.from,plan.from)||a.chainId!=="0x13882"||a.value!=="0x0"||BigInt(a.nonce)!==BigInt(nonce)||(!eq(a.to,plan.registry)&&!eq(a.to,plan.registrar)))throw Error("Unexpected write");
     switch(x.name){
      case "setSubnodeOwner":if(delegated||!eq(x.args[0],e.ZeroHash)||!eq(x.args[1],e.id("very"))||!eq(x.args[2],plan.registrar))throw Error("Bad delegation");delegated=true;break;
      case "activate":if(!delegated||active)throw Error("Bad activation");active=true;break;
      case "commit":if(!active||owner)throw Error("Bad commit");commitment=x.args[0];commitAt=now;break;
      case "register":if(!active||owner||now-commitAt<60n||!eq(commitment,e.id(x.args[0]+x.args[2]))||x.args[1]!==p.YEAR)throw Error("Bad reveal");owner=plan.from;record=owner;expires=now+p.YEAR;commitment=null;commitAt=0n;break;
      case "renew":if(!eq(owner,plan.from)||x.args[1]!==p.YEAR)throw Error("Bad renewal");expires+=p.YEAR;break;
      case "setAddr":if(!eq(owner,plan.from))throw Error("Bad record");record=x.args[1];break;
      case "setReverse":if(!eq(record,plan.from))throw Error("Bad primary");primary=x.args[0]+".very";break;
      case "transfer":if(!eq(owner,plan.from))throw Error("Bad transfer");owner=x.args[1];record=zero;primary="";break;
      default:throw Error("Unapproved write method "+x.name);
     }
     const hash="0x"+(100+nonce).toString(16).padStart(64,"0");
     seen.push({name:x.name,to:a.to,value:a.value,chain:a.chainId});txs.set(hash,{...a,hash,input:a.data});receipts.set(hash,{transactionHash:hash,status:"0x1",from:a.from,to:a.to});nonce++;return hash;
    }
    default:throw Error("Unexpected method "+method);
   }
  }};
 },{plan});
 const origin="http://127.0.0.1:"+server.address().port;for(const path of ["/","/amoy","/amoy/","/amoy/testing","/amoy/testing/","/amoy/testing/?utm_source=chat","/amoy/index.html","/amoy/testing/index.html"]){const response=await page.goto(origin+path);assert.equal(response.status(),200,path);assert.equal(await page.locator("html").getAttribute("data-release"),"amoy-hosting-v2");assert.ok(await page.locator("#connect").isEnabled());assert.ok(await page.locator("#delegate").isDisabled());assert.equal(await page.locator("#first").count(),0);assert.equal(await page.locator("#second").count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 const version=await (await page.request.get(origin+"/amoy-version.json")).json();assert.equal(version.chainId,80002);assert.equal(version.mainnetWrites,false);assert.equal(version.payments,false);
 await page.goto(origin);assert.equal((await page.evaluate(()=>window.sent())).length,0);
 const enabled=async id=>page.waitForFunction(id=>!document.getElementById(id).disabled,id);
 const text=async(id,s)=>page.waitForFunction(([id,s])=>document.getElementById(id).textContent.includes(s),[id,s]);
 await page.locator("#connect").click();await text("status","Switch MetaMask");assert.ok(await page.locator("#delegate").isDisabled());
 await page.evaluate(()=>{window.switchChain();window.wrongAccount();});await page.locator("#connect").click();await text("status","Select the approved");assert.equal((await page.evaluate(()=>window.sent())).length,0);
 await page.evaluate(()=>window.rightAccount());await page.locator("#connect").click();await enabled("delegate");assert.ok(await page.locator("#activate").isDisabled());assert.ok(await page.locator("#commit").isDisabled());
 await page.evaluate(()=>window.rejectNext());await page.locator("#delegate").click();await text("status","approval declined");assert.equal((await page.evaluate(()=>window.sent())).length,0);
 await page.locator("#refresh").click();await enabled("delegate");await page.locator("#delegate").click();await enabled("activate");await page.locator("#activate").click();await enabled("commit");assert.ok(await page.locator("#register").isDisabled());
 await page.locator("#commit").click();await text("name-status","Wait");assert.ok(await page.locator("#register").isDisabled());
 await page.evaluate(()=>window.advance());await page.locator("#refresh").click();await enabled("register");await page.locator("#register").click();await enabled("renew");await text("owner",plan.from);
 await page.locator("#renew").click();await enabled("renew");await page.locator("#set-reverse").click();await text("reverse","mushee-test.very");
 const recipient="0x"+"22".repeat(20);await page.locator("#record").fill(recipient);await page.locator("#set-address").click();await text("resolved",recipient);await enabled("renew");
 await page.locator("#recipient").fill(recipient);assert.ok(await page.locator("#transfer").isDisabled());await page.locator("#transfer-confirm").check();await enabled("transfer");await page.locator("#transfer").click();await text("owner",recipient);assert.ok(await page.locator("#transfer").isDisabled());
 const writes=await page.evaluate(()=>window.sent());assert.deepEqual(writes.map(x=>x.name),["setSubnodeOwner","activate","commit","register","renew","setReverse","setAddr","transfer"]);assert.ok(writes.every(x=>x.value==="0x0"&&x.chain==="0x13882"));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
 console.log("Amoy QA browser: verified original receipts; wrong chain/account and rejected approval blocked; delegation, activation, timed commit/reveal, renewal, primary name, record and transfer simulated. Exactly eight zero-value Amoy requests; no public writes.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
