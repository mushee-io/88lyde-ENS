import http from "node:http";
import {localSnapshot} from "../points/store.mjs";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const routes=new Map([["/","dist/index.html"],["/index.html","dist/index.html"],["/styles.css","dist/styles.css"],["/src/app.mjs","dist/src/app.mjs"],["/src/core.mjs","dist/src/core.mjs"],["/src/local.mjs","dist/src/local.mjs"],["/src/abi.mjs","dist/src/abi.mjs"],["/src/points.mjs","dist/src/points.mjs"],["/vendor/ethers.min.js","dist/vendor/ethers.min.js"],["/local-config.json","local-config.json"]]);
http.createServer(async(req,res)=>{
  if(!["127.0.0.1:4173","localhost:4173"].includes(req.headers.host)||req.method!=="GET"){res.writeHead(403).end();return;}
  if(!req.url||req.url.length>2048||!req.url.startsWith("/")||req.url.startsWith("//")){res.writeHead(400).end();return;}
  if(req.headers["sec-fetch-site"]==="cross-site"||req.headers.origin&&!["http://127.0.0.1:4173","http://localhost:4173"].includes(req.headers.origin)){res.writeHead(403).end();return;}
  let requestUrl;try{requestUrl=new URL(req.url,"http://127.0.0.1:4173");}catch{res.writeHead(400).end();return;}
  if(requestUrl.pathname==="/api/local-points"){
    const account=requestUrl.searchParams.get("account");
    const headers={"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
    if(!/^0x[0-9a-f]{40}$/i.test(account??"")){res.writeHead(400,headers).end(JSON.stringify({error:"Invalid address"}));return;}
    try{const snapshot=await localSnapshot(account);res.writeHead(200,headers).end(JSON.stringify(snapshot));}
    catch{res.writeHead(503,headers).end(JSON.stringify({error:"Local points index unavailable or stale"}));}return;
  }
  const path=routes.get(req.url);
  if(!path){res.writeHead(404).end();return;}
  try{const data=await readFile(root+path);res.writeHead(200,{"Content-Type":path.endsWith(".html")?"text/html; charset=utf-8":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"text/javascript","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' http://127.0.0.1:8545; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}).end(data);}catch{res.writeHead(404).end();}
}).listen(4173,"127.0.0.1",()=>console.log("Local preview: http://127.0.0.1:4173"));
