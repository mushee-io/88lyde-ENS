// Production-candidate read-only wallet adapter. No signing or public transaction methods.
export const VERY_CHAIN=4613n;
const allowed=new Set(["eth_accounts","eth_requestAccounts","eth_chainId"]);
export async function walletRequest(provider,method){
 if(!allowed.has(method))throw Error("Wallet operation disabled");
 if(!provider||typeof provider.request!=="function")throw Error("No compatible browser wallet detected");
 return provider.request({method});
}
export function normalizeAccounts(value){
 if(!Array.isArray(value)||value.length>100||value.some(a=>typeof a!=="string"||!/^0x[0-9a-f]{40}$/i.test(a)||/^0x0{40}$/i.test(a)))throw Error("Invalid wallet accounts");
 return [...new Set(value.map(a=>a.toLowerCase()))];
}
export function parseChain(value){
 if(typeof value!=="string"||!/^0x[0-9a-f]{1,16}$/i.test(value))throw Error("Invalid chain ID");
 return BigInt(value);
}
export class ReadOnlyWallet{
 #provider;#publish;#generation=0;#handlers=[];#active=false;
 constructor(provider,publish){this.#provider=provider;this.#publish=publish;}
 #emit(status,account=null,chain=null){this.#publish({status,account,chain:chain===null?null:String(chain)});}
 async connect(){
  this.disconnect();
  const p=this.#provider;
  if(!p||typeof p.request!=="function"||typeof p.on!=="function"||typeof p.removeListener!=="function"){this.#emit("unavailable");return;}
  this.#active=true;
  const refresh=()=>{if(this.#active)void this.refresh();};
  const disconnect=()=>this.disconnect();
  this.#handlers=[["accountsChanged",refresh],["chainChanged",refresh],["disconnect",disconnect]];
  for(const [event,fn] of this.#handlers)p.on(event,fn);
  const generation=++this.#generation;this.#emit("connecting");
  try{await walletRequest(p,"eth_requestAccounts");if(this.#active&&generation===this.#generation)await this.refresh();}
  catch{if(this.#active&&generation===this.#generation){this.disconnect();this.#emit("rejected");}}
 }
 async refresh(){
  if(!this.#active)return;
  const generation=++this.#generation;this.#emit("checking");
  try{
   const chain1=parseChain(await walletRequest(this.#provider,"eth_chainId"));
   const accounts=normalizeAccounts(await walletRequest(this.#provider,"eth_accounts"));
   const chain2=parseChain(await walletRequest(this.#provider,"eth_chainId"));
   if(!this.#active||generation!==this.#generation)return;
   if(chain1!==chain2){this.#emit("changed");return;}
   if(chain2!==VERY_CHAIN){this.#emit("wrong-chain",null,chain2);return;}
   if(!accounts.length){this.#emit("disconnected");return;}
   this.#emit("connected",accounts[0],chain2);
  }catch{if(this.#active&&generation===this.#generation)this.#emit("unavailable");}
 }
 disconnect(){
  this.#active=false;++this.#generation;
  for(const [event,fn] of this.#handlers){try{this.#provider.removeListener(event,fn);}catch{}}
  this.#handlers=[];this.#emit("disconnected");
 }
}
