import { Contract, JsonRpcProvider, getAddress, isAddress, Interface, randomBytes, hexlify } from "../vendor/ethers.min.js";
import {ABI} from "./abi.mjs";
import {LOCAL_RPC, LOCAL_CHAIN, isLocalOrigin, durationFor, parseLabel, pendingKey, commitWindow} from "./core.mjs";

const WRITES = new Set(["commit","register","renew","transfer","setAddr","setReverse","clearReverse","setText","setContenthash"]);
export class LocalClient {
  constructor(provider,address) {
    this.provider=provider; this.address=getAddress(address);
    this.contract=new Contract(this.address,ABI,provider);
    this.account=null;
  }
  static async connect(config,origin) {
    if (!isLocalOrigin(origin)) throw Error("Local contract mode is loopback-only.");
    if (!config || !isAddress(config.registrar)) throw Error("Run local:setup and restart the local server.");
    const provider=new JsonRpcProvider(LOCAL_RPC,Number(LOCAL_CHAIN),{staticNetwork:true});
    const client=new LocalClient(provider,config.registrar);
    await client.guard();
    return client;
  }
  async guard() {
    if (!isLocalOrigin(globalThis.location?.origin || "")) throw Error("Loopback origin required.");
    const chain=BigInt(await this.provider.send("eth_chainId",[]));
    if (chain !== LOCAL_CHAIN) throw Error("Wrong chain: expected local Anvil 31337.");
    const version=await this.provider.send("web3_clientVersion",[]);
    if (!String(version).toLowerCase().includes("anvil")) throw Error("Expected an Anvil development RPC.");
    if (await this.provider.getCode(this.address)==="0x") throw Error("Registrar contract not found.");
    if (!(await this.contract.namespaceActive())) throw Error("Namespace inactive.");
  }
  async accounts() {
    await this.guard();
    return (await this.provider.send("eth_accounts",[])).map(getAddress);
  }
  async select(account) {
    const a=getAddress(account);
    if (!(await this.accounts()).includes(a)) throw Error("Select an unlocked local test account.");
    this.account=a; return a;
  }
  async write(method,args=[]) {
    if (!WRITES.has(method)) throw Error("Unsupported write.");
    await this.guard();
    const account=this.account;
    if (!account || !(await this.accounts()).includes(account)) throw Error("Connect a local test account.");
    const signer=await this.provider.getSigner(account);
    const data=new Interface(ABI).encodeFunctionData(method,args);
    // No injected-wallet send, network switch, user-supplied RPC, or payable value.
    await this.provider.call({to:this.address,from:account,data,value:0n});
    await this.guard();
    const hash=await this.provider.send("eth_sendTransaction",[{from:account,to:this.address,data,value:"0x0"}]);
    const receipt=await this.provider.waitForTransaction(hash,1,30000);
    if (!receipt || receipt.status!==1) throw Error("Local transaction not confirmed. Check Anvil.");
    return receipt;
  }
  async latestTime() {
    const b=await this.provider.send("eth_getBlockByNumber",["latest",false]);
    return Number(BigInt(b.timestamp));
  }
  async mine() { await this.guard(); await this.provider.send("evm_mine",[]); }
  async lookup(input,years) {
    const label=parseLabel(input), node=await this.contract.nodeFor(label);
    const [active,available,reserved,lease,owner,address,quote,now]=await Promise.all([
      this.contract.namespaceActive(),this.contract.available(label),this.contract.reserved(node),this.contract.leases(node),
      this.contract.ownerOf(node),this.contract.addr(node),this.contract.quote(label,durationFor(years)),this.latestTime()]);
    return {label,node,active,available,reserved,registrant:lease.registrant,expires:Number(lease.expires),owner,address,
      amount:quote.amount,version:quote.version,now};
  }
  storageKey(label) {
    if (!this.account) throw Error("Select a local test account.");
    return pendingKey(this.address,this.account,label);
  }
  async begin(label,years,storage) {
    label=parseLabel(label); const duration=durationFor(years), account=this.account;
    const key=this.storageKey(label);
    const found=await this.lookup(label,years);
    if (!found.available) throw Error("Name not available.");
    if(storage.getItem(key)) throw Error("A pending commitment exists. Check its status or discard it.");
    const secret=hexlify(randomBytes(32));
    const commitment=await this.contract.makeCommitment(label,account,duration,secret);
    // Save before submission so an interrupted confirmation does not lose the secret.
    storage.setItem(key,JSON.stringify({label,duration,secret,commitment,account}));
    await this.write("commit",[commitment]);
    return this.pending(label,storage);
  }
  async pending(label,storage) {
    const raw=storage.getItem(this.storageKey(label));
    if (!raw) return null;
    const p=JSON.parse(raw);
    const expected=await this.contract.makeCommitment(p.label,this.account,p.duration,p.secret);
    if (p.account!==this.account || p.label!==parseLabel(label) || expected!==p.commitment) throw Error("Invalid local commitment record.");
    const c=await this.contract.commitments(this.account,p.commitment);
    return {...p,...commitWindow(await this.latestTime(),Number(c.timestamp),c.exists)};
  }
  async reveal(label,storage) {
    const key=this.storageKey(label), p=await this.pending(label,storage);
    if (!p || p.state!=="ready") throw Error("Commitment is not ready.");
    await this.write("register",[p.label,p.duration,p.secret]);
    storage.removeItem(key);
  }
  async names() {
    if(!this.account) return [];
    // Bounded local discovery; manual name lookup covers older entries.
    const tip=await this.provider.getBlockNumber(), from=Math.max(0,tip-2000);
    const logs=await this.contract.queryFilter(this.contract.filters.Registered(),from,tip);
    const labels=[...new Set(logs.map(log=>log.args.label))];
    const results=await Promise.all(labels.map(label=>this.lookup(label,1)));
    return results.filter(x=>x.registrant.toLowerCase()===this.account.toLowerCase() && x.now<x.expires+30*86400);
  }
}
