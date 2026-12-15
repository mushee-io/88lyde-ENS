import test from "node:test";import assert from "node:assert/strict";import {ReadOnlyWallet} from "../release/wallet.mjs";
const a="0x"+"11".repeat(20),b="0x"+"22".repeat(20);
test("stale asynchronous wallet read cannot restore a disconnected address",async()=>{
 const listeners=new Map(),states=[];let delay=false,release;const p={on(k,f){listeners.set(k,f)},removeListener(k,f){if(listeners.get(k)===f)listeners.delete(k)},async request({method}){if(method==="eth_chainId")return "0x1205";if(method==="eth_requestAccounts")return [a];if(method==="eth_accounts"){if(delay)return new Promise(r=>release=r);return [a];}throw Error("prohibited");}};
 const w=new ReadOnlyWallet(p,s=>states.push(s));await w.connect();assert.equal(states.at(-1).account,a);
 delay=true;const refresh=w.refresh();await new Promise(r=>setImmediate(r));w.disconnect();release([b]);await refresh;assert.equal(states.at(-1).account,null);assert.equal(states.at(-1).status,"disconnected");
});
test("account and network events clear stale identity",async()=>{
 const listeners=new Map(),states=[];let chain="0x1205",accounts=[a];const p={on(k,f){listeners.set(k,f)},removeListener(k,f){if(listeners.get(k)===f)listeners.delete(k)},async request({method}){if(method==="eth_chainId")return chain;if(method==="eth_requestAccounts"||method==="eth_accounts")return accounts;throw Error("prohibited");}};
 const w=new ReadOnlyWallet(p,s=>states.push(s));await w.connect();accounts=[b];listeners.get("accountsChanged")(accounts);await new Promise(r=>setImmediate(r));assert.equal(states.at(-1).account,b);
 chain="0x1";listeners.get("chainChanged")(chain);await new Promise(r=>setImmediate(r));assert.equal(states.at(-1).status,"wrong-chain");assert.equal(states.at(-1).account,null);listeners.get("disconnect")();assert.equal(listeners.size,0);
});
test("chain changing during reads never produces verified connected state",async()=>{
 const states=[];let n=0;const p={on(){},removeListener(){},async request({method}){if(method==="eth_chainId")return ++n===1?"0x1205":"0x1";if(method==="eth_requestAccounts"||method==="eth_accounts")return [a];throw Error("prohibited");}};
 const w=new ReadOnlyWallet(p,s=>states.push(s));await w.connect();assert.equal(states.at(-1).status,"changed");assert.equal(states.at(-1).account,null);
});
