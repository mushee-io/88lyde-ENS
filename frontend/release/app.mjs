import {ReadOnlyWallet} from "./wallet.mjs";
const $=id=>document.getElementById(id);
let session=null;
const labels={disconnected:"Not connected. No wallet information stored.",connecting:"Requesting permission to view your address…",checking:"Checking wallet network…",connected:"Address visible · VERY Mainnet · read-only",unavailable:"Compatible browser wallet unavailable. No transaction requested.",rejected:"Wallet connection declined or unavailable.",changed:"Network changed during verification. Refresh connection.", "wrong-chain":"Wrong network. Select VERY Mainnet (4613) manually in your wallet."};
function render(s){$("wallet-status").textContent=labels[s.status]||"Wallet unavailable";$("wallet-address").textContent=s.account||"—";$("wallet-chain").textContent=s.chain||"—";$("wallet-connect").disabled=["connecting","checking"].includes(s.status);$("wallet-disconnect").disabled=s.status==="disconnected"; }
$("wallet-connect").addEventListener("click",async()=>{session?.disconnect();session=new ReadOnlyWallet(window.ethereum,render);await session.connect();});
$("wallet-disconnect").addEventListener("click",()=>{session?.disconnect();session=null;});
window.addEventListener("pagehide",()=>session?.disconnect());
$("search").addEventListener("submit",e=>{e.preventDefault();let label=$("name").value.trim();if(label.endsWith(".very"))label=label.slice(0,-5);$("preview-result").textContent=/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(label)?label+".very — availability not checked. Registration is closed.":"Use 3–63 lowercase letters, numbers or interior hyphens.";});
