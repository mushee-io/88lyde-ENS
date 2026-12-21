import {Interface,ZeroHash,ZeroAddress,id,solidityPackedKeccak256,getAddress,toQuantity} from "./ethers.min.js";
export const CHAIN=80002n, WALLET="0xB2b3c1bc6de1b0d812F6b574549DFa1C092C5942", REGISTRY="0x6bb04e5B146c2e9fE1FC80A4936596d6D0627F95", REGISTRAR="0x7762591e96429108d961f5740F99d863E8AD354A";
export const RECEIPTS=["0xdfbd044cba7d39ae5138c6f83588ea453d256b31532a01b50b3e72218ba7b1ca","0x19a81f3d165e1d1ab0844fdcaa1b342a06a469996dd5995fb614bd3927dad884"];
export const YEAR=365n*24n*60n*60n, MIN_AGE=60n, MAX_AGE=86400n, ROOT=solidityPackedKeccak256(["bytes32","bytes32"],[ZeroHash,id("very")]), ZERO=ZeroAddress;
export const FEE_CAP=234256000006n;
export const ri=new Interface(["function owner(bytes32) view returns(address)","function setSubnodeOwner(bytes32,bytes32,address) returns(bytes32)"]);
export const ei=new Interface(["function registry() view returns(address)","function policyAdmin() view returns(address)","function root() view returns(bytes32)","function activated() view returns(bool)","function namespaceActive() view returns(bool)","function activate()","function nodeFor(string) view returns(bytes32)","function available(string) view returns(bool)","function leases(bytes32) view returns(address,uint256,address)","function ownerOf(bytes32) view returns(address)","function addr(bytes32) view returns(address)","function commitments(address,bytes32) view returns(uint256,bool)","function makeCommitment(string,address,uint256,bytes32) view returns(bytes32)","function commit(bytes32)","function register(string,uint256,bytes32) returns(bytes32)","function renew(string,uint256)","function setAddr(bytes32,address)","function setReverse(string)","function reverseName(address) view returns(string)","function transfer(bytes32,address)"]);
export const eq=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.toLowerCase()===b.toLowerCase(),isHash=s=>typeof s==="string"&&/^0x[0-9a-f]{64}$/i.test(s),q=toQuantity;
export function label(input){const s=String(input).trim().replace(/\.very$/,"");if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(s))throw Error("Use 3–63 lowercase letters, numbers or interior hyphens.");return s;}
export function safeAddress(input,{transfer=false}={}){const a=getAddress(String(input).trim());if(eq(a,ZERO)||eq(a,REGISTRY)||eq(a,REGISTRAR)||(transfer&&eq(a,WALLET)))throw Error("Use a valid external test-wallet address.");return a;}
export const operations={
 delegate:()=>({to:REGISTRY,data:ri.encodeFunctionData("setSubnodeOwner",[ZeroHash,id("very"),REGISTRAR]),cap:400000n}),
 activate:()=>({to:REGISTRAR,data:ei.encodeFunctionData("activate"),cap:400000n}),
 commit:c=>({to:REGISTRAR,data:ei.encodeFunctionData("commit",[c]),cap:350000n}),
 register:(n,s)=>({to:REGISTRAR,data:ei.encodeFunctionData("register",[label(n),YEAR,s]),cap:1200000n}),
 renew:n=>({to:REGISTRAR,data:ei.encodeFunctionData("renew",[label(n),YEAR]),cap:400000n}),
 address:(n,a)=>({to:REGISTRAR,data:ei.encodeFunctionData("setAddr",[n,safeAddress(a)]),cap:400000n}),
 reverse:n=>({to:REGISTRAR,data:ei.encodeFunctionData("setReverse",[label(n)]),cap:400000n}),
 transfer:(n,a)=>({to:REGISTRAR,data:ei.encodeFunctionData("transfer",[n,safeAddress(a,{transfer:true})]),cap:400000n})
};
export function sameTransaction(t,r,h,w,to,data,nonce){return !!t&&!!r&&eq(t.hash,h)&&eq(r.transactionHash,h)&&eq(t.from,w)&&eq(r.from,w)&&(to===null?t.to===null&&r.to===null:eq(t.to,to)&&eq(r.to,to))&&BigInt(t.nonce)===BigInt(nonce)&&BigInt(t.value)===0n&&eq(t.input??t.data,data)&&(t.chainId==null||BigInt(t.chainId)===CHAIN);}
export function createTx(op,nonce,gas,price){if(!eq(op.to,REGISTRY)&&!eq(op.to,REGISTRAR))throw Error("Unapproved destination");if(gas<=0n||gas>op.cap||price<=0n||price>FEE_CAP)throw Error("Gas exceeds reviewed limits");return {from:WALLET,to:op.to,data:op.data,value:"0x0",nonce:q(nonce),gas:q(gas),gasPrice:q(price),chainId:q(CHAIN)};}
