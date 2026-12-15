import {initPoints} from "./points.mjs";
import {formatEther,getAddress,isAddress} from "../vendor/ethers.min.js";
import {parseLabel,previewQuote,durationFor,leaseStatus,isLocalOrigin,textKey,validateText,validateContent,DEFAULT_RESERVED,ZERO} from "./core.mjs";
import {LocalClient} from "./local.mjs";
const $=id=>document.getElementById(id);
let local=null, currentLabel="", managedLabel="", busy=false;
const actions=["commit","reveal","refresh-commit","mine","discard"];
function message(text,error=false){$("feedback").textContent=text;$("feedback").dataset.error=String(error);}
function show(id,value){$(id).hidden=!value;}
function text(id,value){$(id).textContent=value;}
function run(fn){return async event=>{event?.preventDefault();if(busy)return;busy=true;document.body.setAttribute('aria-busy','true');try{await fn();}catch(e){message(e.shortMessage||e.message||"Operation failed.",true);}finally{busy=false;document.body.setAttribute('aria-busy','false');}};}
function connected(){if(!local?.account)throw Error("Connect an unlocked local test account first.");return local;}
function address(value){if(!isAddress(value))throw Error("Enter a valid EVM address.");return getAddress(value);}
function equal(a,b){return a?.toLowerCase()===b?.toLowerCase();}
const storage=window.sessionStorage;
async function lookup(){
  currentLabel=parseLabel($("name").value);
  const years=$("years").value;
  text("result-name",currentLabel+".very");show("result",true);show("register-actions",false);text("commit-status","");
  if(!local){
    text("status",DEFAULT_RESERVED.includes(currentLabel)?"Reserved in default policy":"Availability not checked");
    text("quote",formatEther(previewQuote(currentLabel,years))+" units");
    text("policy","Illustrative default quote");
    text("forward","Not connected");
    text("lookup-note","Preview only. No live name or price data. Registration is disabled.");
    return;
  }
  const r=await local.lookup(currentLabel,years);
  text("status",leaseStatus(r));text("quote",formatEther(r.amount)+" local units");
  text("policy","Policy v"+r.version+" · no charge");
  text("forward",r.address===ZERO?"Not set":r.address);
  text("lookup-note",r.expires?"Recorded expiry: "+new Date(r.expires*1000).toLocaleString()+" · local chain":"Local Anvil data only. Quotes are not collected.");
  show("register-actions",Boolean(local.account));$("commit").disabled=!r.available;
  if(local.account)await pending();
}
async function pending(){
  $("reveal").disabled=true;
  if(!local?.account||!currentLabel)return;
  const p=await local.pending(currentLabel,storage);
  $("discard").disabled=!p;
  if(!p){text("commit-status","No commitment stored in this tab.");return;}
  $("commit").disabled=true;$("reveal").disabled=p.state!=="ready";
  text("commit-status",p.state==="waiting"?"Wait "+p.remaining+" chain seconds; mine or refresh a local block.":p.state==="ready"?"Ready to reveal · "+p.duration/31536000+" year(s).":p.state==="expired"?"Commitment expired. Discard to start again.":"Commitment not found on local chain. Discard or inspect the local transaction.");
}
async function connect(){
  if(!isLocalOrigin(location.origin))throw Error("Preview only outside localhost. Public wallet writes are disabled.");
  const response=await fetch("./local-config.json",{cache:"no-store"});
  if(!response.ok)throw Error("Run local setup first.");
  const candidate=await LocalClient.connect(await response.json(),location.origin);
  const accounts=await candidate.accounts();
  if(!accounts.length)throw Error("No unlocked Anvil accounts.");
  await candidate.select(accounts[0]);local=candidate;
  const select=$("accounts");select.replaceChildren();
  for(const a of accounts){const o=document.createElement("option");o.value=a;o.textContent=a;select.append(o);}
  select.disabled=false;text("mode","Local Anvil · chain 31337 · test transactions only");
  text("wallet","Local wallet connected");
  await accountChanged();message("Local test wallet connected.");
}
async function accountChanged(){
  await local.select($("accounts").value);text("account",local.account);
  $("reverse-address").value=local.account;managedLabel="";show("manage",false);
  await refreshNames();if(currentLabel)await lookup();
}
async function refreshNames(){
  const client=connected(), list=$("owned");list.replaceChildren();
  const names=await client.names();
  if(!names.length){const p=document.createElement("p");p.className="mini";p.textContent="No names found in the latest 2,000 local blocks. You can also open a name manually.";list.append(p);}
  for(const item of names){const b=document.createElement("button");b.className="outline";b.textContent=item.label+".very";b.addEventListener("click",run(async()=>{$("manage-label").value=item.label;await openManaged();}));list.append(b);}
}
async function openManaged(){
  const client=connected(), label=parseLabel($("manage-label").value);
  const r=await client.lookup(label,1);
  if(!equal(r.registrant,client.account)||r.now>=r.expires+30*86400)throw Error("This wallet does not hold that lease.");
  managedLabel=label;show("manage",true);text("manage-title",label+".very");
  const live=equal(r.owner,client.account);
  text("manage-state",leaseStatus(r)+" · expires "+new Date(r.expires*1000).toLocaleString()+" · quotes only; no payments.");
  $("address-value").value=r.address;$("recipient").value="";$("record-value").value="";$("content-value").value="0x";
  for(const id of ["address-form","transfer-form","text-form","content-form"]){for(const field of $(id).querySelectorAll("input,textarea,button"))field.disabled=!live;}
  $("primary").disabled=!live||!equal(r.address,client.account);
}
async function node(){return connected().contract.nodeFor(parseLabel(managedLabel));}
async function mutate(method,args){const c=connected();await c.write(method,args);message("Confirmed on local Anvil. No public transaction.");if(managedLabel)await openManaged();await refreshNames();if(currentLabel)await lookup();}
$("search").addEventListener("submit",run(lookup));
$("years").addEventListener("change",run(lookup));
$("wallet").addEventListener("click",run(connect));
$("accounts").addEventListener("change",run(accountChanged));
$("commit").addEventListener("click",run(async()=>{await connected().begin(currentLabel,$("years").value,storage);await pending();message("Local commitment confirmed. Keep this tab open.");}));
$("reveal").addEventListener("click",run(async()=>{await connected().reveal(currentLabel,storage);await lookup();await refreshNames();message("Name registered on local Anvil.");}));
$("refresh-commit").addEventListener("click",run(pending));
$("mine").addEventListener("click",run(async()=>{await connected().mine();await pending();}));
$("discard").addEventListener("click",run(async()=>{const c=connected();if(confirm("Discard this tab's secret? An unrevealed commitment cannot be recovered without it.")){storage.removeItem(c.storageKey(currentLabel));await lookup();}}));
$("refresh-names").addEventListener("click",run(refreshNames));
$("manage-search").addEventListener("submit",run(openManaged));
$("address-form").addEventListener("submit",run(async()=>mutate("setAddr",[await node(),address($("address-value").value)])));
$("renew-form").addEventListener("submit",run(async()=>mutate("renew",[managedLabel,durationFor($("renew-years").value)])));
$("transfer-form").addEventListener("submit",run(async()=>{const recipient=address($("recipient").value);if(recipient===ZERO)throw Error("Zero recipient.");if(!confirm("Transfer this local lease and clear its previous records?"))return;await connected().write("transfer",[await node(),recipient]);managedLabel="";show("manage",false);await refreshNames();if(currentLabel)await lookup();message("Local transfer confirmed.");}));
$("primary").addEventListener("click",run(async()=>mutate("setReverse",[managedLabel])));
$("clear-primary").addEventListener("click",run(async()=>mutate("clearReverse",[])));
$("text-form").addEventListener("submit",run(async()=>mutate("setText",[await node(),textKey($("record-key").value),validateText($("record-value").value)])));
$("load-text").addEventListener("click",run(async()=>{$("record-value").value=await connected().contract.text(await node(),textKey($("record-key").value));}));
$("content-form").addEventListener("submit",run(async()=>mutate("setContenthash",[await node(),validateContent($("content-value").value)])));
$("load-content").addEventListener("click",run(async()=>{$("content-value").value=await connected().contract.contenthash(await node());}));
$("reverse-form").addEventListener("submit",run(async()=>{const a=address($("reverse-address").value);if(!local){text("reverse-result","Preview only. Connect local Anvil to resolve.");return;}text("reverse-result",await local.contract.reverseName(a)||"No verified primary name.");}));
if(!isLocalOrigin(location.origin)){$("wallet").disabled=true;$("wallet").textContent="Preview only";}

initPoints();
