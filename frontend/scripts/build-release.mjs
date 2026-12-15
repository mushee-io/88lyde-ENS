import {rm,mkdir,copyFile,readdir,readFile} from "node:fs/promises";
const dir=new URL("../release-dist/",import.meta.url);
await rm(dir,{recursive:true,force:true});await mkdir(dir,{recursive:true});
for(const f of ["index.html","app.mjs","wallet.mjs"])await copyFile(new URL("../release/"+f,import.meta.url),new URL(f,dir));
await copyFile(new URL("../styles.css",import.meta.url),new URL("styles.css",dir));
const expected=["app.mjs","index.html","styles.css","wallet.mjs"];
if(JSON.stringify((await readdir(dir)).sort())!==JSON.stringify(expected))throw Error("Unexpected release artifact");
for(const f of expected){const s=await readFile(new URL(f,dir),"utf8");if(/eth_send(?:Raw)?Transaction|personal_sign|eth_sign|127\.0\.0\.1:8545|local-config\.json|points-data|wallet_switchEthereumChain|wallet_addEthereumChain/.test(s))throw Error("Prohibited release content "+f);}
console.log("Four-file read-only release candidate; no local adapter, ledger, signer, contract address or network RPC bundled.");
