import {plan} from "./plan.mjs";
const $=id=>document.getElementById(id),status=s=>{$("status").textContent=s;},q=n=>"0x"+BigInt(n).toString(16),lower=s=>String(s).toLowerCase(),eq=(a,b)=>lower(a)===lower(b);
const chain=80002n, wallet=plan.from, key="lidde-amoy:"+wallet+":"+plan.registry;let p,busy=false,ready=false,confirmed=[null,null];
const methods=new Set(["eth_requestAccounts","eth_accounts","eth_chainId","eth_getTransactionCount","eth_getBalance","eth_gasPrice","eth_getCode","eth_estimateGas","eth_getTransactionReceipt","eth_getTransactionByHash","eth_call","eth_sendTransaction"]);
const read=(m,params=[])=>{if(!methods.has(m)||m==="eth_sendTransaction")throw Error("Operation blocked");return p.request({method:m,params});};
function render(){ $("connect").disabled=busy;$("first").disabled=busy||!ready||!!confirmed[0];$("second").disabled=busy||!ready||!confirmed[0]||!!confirmed[1];}
function addr(a){return /^0x[0-9a-f]{40}$/i.test(a);}
function hash(h){return /^0x[0-9a-f]{64}$/i.test(h);}
function saved(i){try{return localStorage.getItem(key+":"+i)}catch{return null}}
function save(i,h){try{localStorage.setItem(key+":"+i,h)}catch{}}
async function context(){if(BigInt(await read("eth_chainId"))!==chain)throw Error("Switch MetaMask to Polygon Amoy (80002).");const accounts=await read("eth_accounts");if(!Array.isArray(accounts)||!eq(accounts[0],wallet))throw Error("Select the funded LIDDE test wallet: "+wallet);}
async function confirm(i,h){
 if(!hash(h))throw Error("Invalid transaction hash");
 const s=plan.steps[i],expected=i===0?plan.registry:plan.registrar;
 await context();
 const r=await read("eth_getTransactionReceipt",[h]);if(!r)return false;
 const t=await read("eth_getTransactionByHash",[h]);
 if(!t||!eq(t.hash,h)||!eq(r.transactionHash,h)||BigInt(r.status)!==1n||!eq(r.from,wallet)||r.to!==null||!eq(r.contractAddress,expected)||!eq(t.from,wallet)||t.to!==null||BigInt(t.nonce)!==BigInt(s.nonce)||BigInt(t.value)!==0n||!eq(t.input,s.data))throw Error("Receipt or transaction differs from reviewed deployment; stop.");
 const code=await read("eth_getCode",[expected,"latest"]);if(!/^0x[0-9a-f]+$/i.test(code)||code==="0x")throw Error("Deployed code missing");
 const checks=i===0?[{data:plan.checks.owner,expected:wallet}]:[{data:plan.checks.registry,expected:plan.registry},{data:plan.checks.policy,expected:wallet}];
 for(const c of checks){const value=await read("eth_call",[{to:expected,data:c.data},"latest"]);if(!/^0x[0-9a-f]{64}$/i.test(value)||!eq("0x"+value.slice(-40),c.expected))throw Error("Contract authority check failed");}
 await context();confirmed[i]=h;$(i===0?"registry":"registrar").textContent="Confirmed: "+expected+" | "+h;return true;
}
async function connect(){
 if(busy)return;busy=true;ready=false;render();
 try{p=window.ethereum;if(!p||typeof p.request!=="function")throw Error("Open this page in a browser with MetaMask.");await read("eth_requestAccounts");await context();
  for(let i=0;i<2;i++){const h=saved(i);if(h&&!await confirm(i,h))throw Error("Previously submitted transaction is pending. Reconnect after confirmation; do not send another.");}
  if(confirmed[1]&&!confirmed[0])throw Error("Registry confirmation missing.");
  const n=BigInt(await read("eth_getTransactionCount",[wallet,"pending"]));const expected=BigInt(plan.nonce)+(confirmed[0]?1n:0n)+(confirmed[1]?1n:0n);if(n!==expected)throw Error("Wallet nonce changed; regenerate reviewed plan instead of sending.");
  const bal=BigInt(await read("eth_getBalance",[wallet,"latest"]));$("details").textContent="Wallet balance: "+(Number(bal)/1e18).toFixed(6)+" test POL. Reviewed fee cap: "+(Number(plan.steps[0].maxFeePerGas)/1e9)+" gwei.";ready=true;status(confirmed[1]?"Both contract deployments confirmed. Namespace activation remains disabled.":"Wallet checked. Review the next deployment in MetaMask.");
 }catch(e){status(e.message||String(e));}finally{busy=false;render();}
}
async function submit(i){
 if(busy||!ready||confirmed[i]||(i===1&&!confirmed[0]))return;busy=true;ready=false;render();
 try{
  await context();const s=plan.steps[i],expected=i===0?plan.registry:plan.registrar;
  if(BigInt(await read("eth_getTransactionCount",[wallet,"pending"]))!==BigInt(s.nonce))throw Error("Nonce changed; stop.");
  if(await read("eth_getCode",[expected,"latest"])!=="0x")throw Error("Expected contract address is already occupied.");
  const gasCap=BigInt(s.gasLimit),feeCap=BigInt(s.maxFeePerGas),gasPrice=BigInt(await read("eth_gasPrice"));if(gasPrice>feeCap)throw Error("Network fee exceeds reviewed cap; regenerate plan.");
  const tx={from:wallet,data:s.data,value:"0x0",nonce:q(s.nonce),gas:q(gasCap),gasPrice:q(gasPrice),chainId:q(chain)};
  if(BigInt(await read("eth_estimateGas",[{from:wallet,data:s.data,value:"0x0"}]))>gasCap)throw Error("Estimated gas exceeds reviewed limit.");
  if(BigInt(await read("eth_getBalance",[wallet,"pending"]))<gasCap*gasPrice)throw Error("Insufficient test POL for this deployment.");
  await context();
  status("Review contract creation in MetaMask. Only approve if network, value and gas are correct.");
  const h=await p.request({method:"eth_sendTransaction",params:[tx]});if(!hash(h))throw Error("Wallet returned an invalid hash.");save(i,h);
  status("Submitted by your wallet: "+h+". Waiting for receipt.");
  for(let attempt=0;attempt<90;attempt++){if(await confirm(i,h)){ready=true;status(i===0?"Registry confirmed. Review Registrar next.":"Both deployments confirmed. Namespace activation is still disabled.");return;}await new Promise(r=>setTimeout(r,2000));}
  status("Transaction pending: "+h+". Reconnect to check; do not resend.");
 }catch(e){status((e.code===4001?"Wallet approval rejected. Reconnect to retry.":e.message)||String(e));}finally{busy=false;render();}
}
if(plan.chainId!==80002||!addr(wallet)||!addr(plan.registry)||!addr(plan.registrar)||plan.steps.length!==2||plan.steps.some((s,i)=>s.to!==null||s.value!=="0"||!eq(s.from,wallet)||s.chainId!==80002||s.nonce!==plan.nonce+i||!/^0x[0-9a-f]+$/i.test(s.data)))throw Error("Invalid testnet plan");
$("account").textContent="Approved account: "+wallet;$("registry").textContent="Predicted address (not deployed): "+plan.registry;$("registrar").textContent="Predicted address (not deployed): "+plan.registrar;
$("connect").onclick=connect;$("first").onclick=()=>submit(0);$("second").onclick=()=>submit(1);render();
