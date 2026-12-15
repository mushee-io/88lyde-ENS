import {localIdentity,syncStore} from "../points/store.mjs";
import {createSource} from "../points/source.mjs";
const identity=await localIdentity();
const ledger=await syncStore({identity,source:createSource(identity.registrar)});
console.log("Local points indexed through block",ledger.blocks.at(-1)?.number??"none","; no public transactions or payouts.");
