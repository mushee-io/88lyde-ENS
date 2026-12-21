import {randomBytes,hexlify,ZeroHash} from "./ethers.min.js";
import {plan} from "../plan.mjs";
import {CHAIN,WALLET,REGISTRY,REGISTRAR,RECEIPTS,YEAR,MIN_AGE,MAX_AGE,ROOT,ZERO,FEE_CAP,ri,ei,eq,isHash,q,label,safeAddress,operations,sameTransaction,createTx} from "./protocol.mjs";
const $=id=>document.getElementById(id),status=s=>{$("status").textContent=s;},base="lidde-amoy-qa-v1:"+REGISTRAR.toLowerCase()+":"+WALLET.toLowerCase();
const readMethods=new Set(["eth_requestAccounts","eth_accounts","eth_chainId","eth_getTransactionCount","eth_getBalance","eth_gasPrice","eth_getCode","eth_estimateGas","eth_getTransactionReceipt","eth_getTransactionByHash","eth_getBlockByNumber","eth_call"]);
let p,busy=false,verified=false,state=null,pending=null;
function load(k){const raw=localStorage.getItem(base+":"+k);return raw===null?null:JSON.parse(raw);}
function save(k,v){localStorage.setItem(base+":"+k,JSON.stringify(v));}
function clear(k){localStorage.removeItem(base+":"+k);}
const read=(method,params=[])=>{if(!readMethods.has(method)||!p)throw Error("Read method not allowed");return p.request({method,params});};
async function context(){if(BigInt(await read("eth_chainId"))!==CHAIN)throw Error("Switch MetaMask to Polygon Amoy (80002).");const accounts=await read("eth_accounts");if(!eq(accounts?.[0],WALLET))throw Error("Select the approved funded test wallet: "+WALLET);}
async function call(to,intf,name,args=[]){const data=intf.encodeFunctionData(name,args);return intf.decodeFunctionResult(name,await read("eth_call",[{to,data},"latest"]));}
const registryCall=(n,a=[])=>call(REGISTRY,ri,n,a),registrarCall=(n,a=[])=>call(REGISTRAR,ei,n,a);
async function verifyDeployment(i){const h=RECEIPTS[i],s=plan.steps[i],a=i===0?REGISTRY:REGISTRAR;
 const r=await read("eth_getTransactionReceipt",[h]),t=await read("eth_getTransactionByHash",[h]);
 if(!sameTransaction(t,r,h,WALLET,null,s.data,s.nonce)||BigInt(r.status)!==1n||!eq(r.contractAddress,a))throw Error("Original deployment receipt could not be verified; stop and refresh.");
 const code=await read("eth_getCode",[a,"latest"]);if(!/^0x(?:[0-9a-f]{2})+$/i.test(code))throw Error("Deployed contract code unavailable.");
}
async function verify(){
 await context();if(plan.chainId!==80002||!eq(plan.from,WALLET)||!eq(plan.registry,REGISTRY)||!eq(plan.registrar,REGISTRAR)||plan.steps.length!==2)throw Error("Invalid reviewed deployment plan");
 await verifyDeployment(0);await verifyDeployment(1);
 if(!eq((await registryCall("owner",[ZeroHash]))[0],WALLET)||!eq((await registrarCall("registry"))[0],REGISTRY)||!eq((await registrarCall("policyAdmin"))[0],WALLET)||!eq((await registrarCall("root"))[0],ROOT))throw Error("Contract authority or namespace mismatch");
 await context();verified=true;$("proof").textContent="Both original contract receipts, creation data, code and authority verified.";
}
async function checkPending(){
 pending=load("pending");if(!pending)return true;
 if(!isHash(pending.hash))return false;
 const r=await read("eth_getTransactionReceipt",[pending.hash]),t=await read("eth_getTransactionByHash",[pending.hash]);if(!r||!t)return false;
 if(!sameTransaction(t,r,pending.hash,WALLET,pending.to,pending.data,pending.nonce))throw Error("Pending receipt differs from expected transaction; stop.");
 if(![0n,1n].includes(BigInt(r.status)))throw Error("Unexpected receipt status; stop.");
 const name=pending.name,action=pending.action;
 if(BigInt(r.status)===1n&&action==="register")clear("commit:"+name);
 const ok=BigInt(r.status)===1n;clear("pending");pending=null;
 status(ok?"Confirmed on Polygon Amoy: "+action+".":"Verified transaction reverted. No successful change; refresh before retry.");
 return true;
}
async function readState(){
 await context();
 const [delegated]=await registryCall("owner",[ROOT]),[activated]=await registrarCall("activated"),[active]=await registrarCall("namespaceActive");
 const n=label($("name").value);const s={delegated,activated,active,name:n};
 if(active){
  const [node]=await registrarCall("nodeFor",[n]);const [available]=await registrarCall("available",[n]);const [owner]=await registrarCall("ownerOf",[node]);const [resolved]=await registrarCall("addr",[node]);const lease=await registrarCall("leases",[node]);const block=await read("eth_getBlockByNumber",["latest",false]);const now=BigInt(block.timestamp);
  Object.assign(s,{node,available,owner,resolved,expires:lease[1],registrant:lease[0],now,reverse:(await registrarCall("reverseName",[WALLET]))[0]});
  const draft=load("commit:"+n);if(draft){if(!isHash(draft.secret)||!isHash(draft.commitment)||!eq(draft.name,n))throw Error("Invalid saved registration commitment; stop.");const [timestamp,exists]=await registrarCall("commitments",[WALLET,draft.commitment]);Object.assign(s,{draft,exists,age:exists?now-timestamp:0n});}
 }
 await context();return s;
}
function render(){
 const s=state,locked=busy||!verified||!s||!!pending,active=s?.active===true,owned=active&&eq(s.owner,WALLET);
 $("connect").disabled=busy;$("refresh").disabled=busy||!verified;$("check").disabled=busy||!verified||!!pending;
 $("delegate").disabled=locked||!eq(s?.delegated,ZERO)||s?.activated===true;
 $("activate").disabled=locked||!eq(s?.delegated,REGISTRAR)||s?.activated===true;
 $("commit").disabled=locked||!active||!s?.available||(s?.exists&&s.age<MAX_AGE);
 $("register").disabled=locked||!active||!s?.available||!s?.exists||s.age<MIN_AGE||s.age>=MAX_AGE;
 $("renew").disabled=locked||!owned;
 $("set-address").disabled=locked||!owned;
 $("set-reverse").disabled=locked||!owned||!eq(s?.resolved,WALLET);
 $("transfer").disabled=locked||!owned||!$("transfer-confirm").checked;
 $("name").disabled=busy||!!pending;
 $("recovery").hidden=!pending;$("verify-pending").disabled=busy||!verified||!pending;
 if(pending)$("pending-info").textContent=pending.action+" | "+(pending.hash??"Hash not yet recorded. Look up this transaction in MetaMask before continuing.");
 if(!s)return;
 $("namespace").textContent=s.active?"Namespace active: .very on Amoy":s.activated?"Activated but no longer active — stop.":eq(s.delegated,REGISTRAR)?"Delegated. Activate Registrar next.":eq(s.delegated,ZERO)?"Not delegated. Delegate .very first.":"Unexpected namespace owner — stop.";
 $("name-status").textContent=!active?"Activate the namespace to check names.":s.available?(s.exists&&s.age<MAX_AGE?(s.age<MIN_AGE?"Commitment confirmed. Wait "+(MIN_AGE-s.age)+" seconds, then refresh.":"Commitment ready. Reveal and register."):"Available — commit a name."):"Not available.";
 $("owner").textContent=active?s.owner:"—";$("resolved").textContent=active?s.resolved:"—";$("expiry").textContent=active&&s.expires>0n?new Date(Number(s.expires)*1000).toISOString():"—";$("reverse").textContent=active?"Primary name: "+(s.reverse||"none"):"Primary name not checked.";
}
async function run(task){if(busy)return;busy=true;render();try{await task();}catch(e){state=null;status(e?.code===4001?"Wallet approval declined. Nothing was sent by this page. Refresh to continue.":String(e?.message||e));}finally{busy=false;try{pending=load("pending");}catch{verified=false;}render();}}
async function refresh(){await context();pending=load("pending");if(pending&&!await checkPending()){state=null;status("Transaction still pending or unverified. Do not resend.");return;}state=await readState();status(state.active?"Amoy namespace active. Select a test operation.":"Wallet and contracts verified. Review the next activation step.");}
function connect(){return run(async()=>{verified=false;state=null;p=window.ethereum?.providers?.find(x=>x.isMetaMask)||window.ethereum;if(!p?.request)throw Error("Open in a browser with MetaMask.");save("storage-test","ok");clear("storage-test");await read("eth_requestAccounts");await verify();await refresh();});}
async function action(name){
 pending=load("pending");if(!verified||pending)throw Error("Connect and verify any pending transaction first.");
 const s=await readState();state=s;let op,draft;
 if(name==="delegate"){if(!eq(s.delegated,ZERO)||s.activated)throw Error("Delegation not allowed in current state");op=operations.delegate();}
 else if(name==="activate"){if(!eq(s.delegated,REGISTRAR)||s.activated)throw Error("Activation not allowed in current state");op=operations.activate();}
 else{
  if(!s.active)throw Error("Namespace is not active");
  if(name==="commit"){
   if(!s.available||(s.exists&&s.age<MAX_AGE))throw Error("Name or commitment unavailable");
   const secret=hexlify(randomBytes(32)),[commitment]=await registrarCall("makeCommitment",[s.name,WALLET,YEAR,secret]);draft={name:s.name,secret,commitment};op=operations.commit(commitment);
  }else if(name==="register"){
   if(!s.available||!s.exists||s.age<MIN_AGE||s.age>=MAX_AGE)throw Error("Commit first and wait for the on-chain eligibility window");op=operations.register(s.name,s.draft.secret);
  }else{
   if(!eq(s.owner,WALLET))throw Error("The approved test wallet does not own this name");
   if(name==="renew")op=operations.renew(s.name);
   else if(name==="address")op=operations.address(s.node,$("record").value);
   else if(name==="reverse"){if(!eq(s.resolved,WALLET))throw Error("Set the forward address to your own test wallet first");op=operations.reverse(s.name);}
   else if(name==="transfer"){if(!$("transfer-confirm").checked)throw Error("Confirm that you control the receiving wallet");op=operations.transfer(s.node,$("recipient").value);}
   else throw Error("Unknown action");
  }
 }
 const nonce=BigInt(await read("eth_getTransactionCount",[WALLET,"latest"]));if(BigInt(await read("eth_getTransactionCount",[WALLET,"pending"]))!==nonce)throw Error("Wallet has a pending transaction. Do not submit.");
 const price=BigInt(await read("eth_gasPrice"));if(price>FEE_CAP)throw Error("Gas price above reviewed cap. Wait and refresh.");
 const estimate=BigInt(await read("eth_estimateGas",[{from:WALLET,to:op.to,data:op.data,value:"0x0"}]));const gas=(estimate*150n+99n)/100n;
 const tx=createTx(op,nonce,gas,price);if(BigInt(await read("eth_getBalance",[WALLET,"pending"]))<gas*price)throw Error("Insufficient test POL for gas");
 await context();if(BigInt(await read("eth_getTransactionCount",[WALLET,"pending"]))!==nonce)throw Error("Nonce changed. Stop.");
 if(load("pending"))throw Error("Another transaction is already pending. Stop.");
 if(draft)save("commit:"+s.name,draft);
 pending={action:name,name:s.name,to:tx.to,data:tx.data,nonce:nonce.toString(),hash:null};save("pending",pending);
 status("Review "+name+" in MetaMask: Amoy 80002, zero transaction value, test POL gas only.");
 let h;try{h=await p.request({method:"eth_sendTransaction",params:[tx]});}catch(e){if(e?.code===4001){clear("pending");pending=null;}throw e;}
 if(!isHash(h))throw Error("Wallet did not return a valid hash; do not resend.");
 pending.hash=h;save("pending",pending);status("Submitted: "+h+". Waiting for receipt; do not resend.");
 for(let i=0;i<30;i++){await context();if(await checkPending()){state=await readState();return;}await new Promise(r=>setTimeout(r,2000));}
 state=null;status("Transaction pending. Refresh on-chain status; do not resend.");
}
$("account").textContent="Approved wallet: "+WALLET;
$("connect").onclick=connect;$("refresh").onclick=()=>run(refresh);$("check").onclick=()=>run(refresh);
$("name").oninput=()=>{state=null;$("name-status").textContent="Click Check name to refresh this label.";$("owner").textContent="—";$("resolved").textContent="—";$("expiry").textContent="—";render();};$("transfer-confirm").onchange=render;
for(const [id,name] of [["delegate","delegate"],["activate","activate"],["commit","commit"],["register","register"],["renew","renew"],["set-address","address"],["set-reverse","reverse"],["transfer","transfer"]])$(id).onclick=()=>run(()=>action(name));
$("verify-pending").onclick=()=>run(async()=>{await context();const h=$("recover-hash").value.trim();pending=load("pending");if(!pending)throw Error("No pending transaction");if(h){if(!isHash(h))throw Error("Invalid transaction hash");if(pending.hash&&!eq(h,pending.hash))throw Error("Saved hash differs");pending.hash=h;save("pending",pending);}await refresh();});
try{pending=load("pending");}catch{}render();
