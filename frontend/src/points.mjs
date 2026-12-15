import {isLocalOrigin} from "./core.mjs";
const $=id=>document.getElementById(id);
let request=0,timer;
function reset(message){$("points-balance").textContent="—";$("points-counts").textContent="";$("points-history").replaceChildren();$("points-policy").textContent="";$("points-status").textContent=message;}
async function refresh(){
 const id=++request;
 const account=$("accounts").value;
 if(!isLocalOrigin(location.origin))return;
 if(!/^0x[0-9a-f]{40}$/i.test(account)){reset("Connect a local test wallet to view points.");return;}
 reset("Checking local points index…");
 try{
  const r=await fetch("/api/local-points?account="+encodeURIComponent(account),{cache:"no-store",signal:AbortSignal.timeout(12000)});
  const v=await r.json();
  if(id!==request)return;
  if(!r.ok||v.mode!=="local-only"||v.chainId!==31337||v.account!==account.toLowerCase()||!/^\d+$/.test(v.points)||v.conversionEnabled!==false||v.withdrawalsEnabled!==false||v.paymentsEnabled!==false)throw Error("Local points index unavailable");
  $("points-balance").textContent=BigInt(v.points).toLocaleString("en-GB");
  $("points-counts").textContent=v.registrations+" registrations · "+v.renewals+" renewals";
  $("points-policy").textContent="Policy v"+v.policy.version+" · +"+v.policy.registration+" registration / +"+v.policy.renewal+" renewal · eligibility caps apply";
  $("points-status").textContent="Local snapshot · block "+(v.indexedBlock??"none")+" · "+v.policy.confirmations+" blocks deep. No cash value.";
  for(const e of v.history){const li=document.createElement("li");li.textContent=e.kind+" · +"+e.points+" points · block "+e.blockNumber;$("points-history").append(li);}
  if(!v.history.length){const li=document.createElement("li");li.textContent="No indexed rewards yet.";$("points-history").append(li);}
 }catch{if(id===request)reset("Points index unavailable or stale. Run npm run points:sync locally, then refresh.");}
}
export function initPoints(){
 if(!isLocalOrigin(location.origin)){reset("Preview only. No live points ledger is connected.");$("points-refresh").disabled=true;return;}
 $("points-refresh").addEventListener("click",refresh);
 $("accounts").addEventListener("change",()=>{clearTimeout(timer);timer=setTimeout(refresh,0);});
 $("wallet").addEventListener("click",()=>{clearTimeout(timer);timer=setTimeout(refresh,1500);});
 setInterval(refresh,15000);
}
