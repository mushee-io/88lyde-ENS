import http from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const routes=new Map([["/","dist/index.html"],["/index.html","dist/index.html"],["/styles.css","dist/styles.css"],["/src/app.mjs","dist/src/app.mjs"],["/src/core.mjs","dist/src/core.mjs"],["/src/local.mjs","dist/src/local.mjs"],["/src/abi.mjs","dist/src/abi.mjs"],["/vendor/ethers.min.js","dist/vendor/ethers.min.js"],["/local-config.json","local-config.json"]]);
http.createServer(async(req,res)=>{
  if(!["127.0.0.1:4173","localhost:4173"].includes(req.headers.host)||req.method!=="GET"){res.writeHead(403).end();return;}
  const path=routes.get(req.url);
  if(!path){res.writeHead(404).end();return;}
  try{const data=await readFile(root+path);res.writeHead(200,{"Content-Type":path.endsWith(".html")?"text/html; charset=utf-8":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"text/javascript","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' http://127.0.0.1:8545; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}).end(data);}catch{res.writeHead(404).end();}
}).listen(4173,"127.0.0.1",()=>console.log("Local preview: http://127.0.0.1:4173"));
