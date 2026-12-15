import {chromium} from "playwright";
import assert from "node:assert/strict";
import {JsonRpcProvider} from "ethers";
const p=new JsonRpcProvider("http://127.0.0.1:8545",31337,{staticNetwork:true,cacheTimeout:-1});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto("http://127.0.0.1:4173");
 await page.locator("#wallet").click();
 await page.waitForFunction(()=>document.querySelector("#mode").textContent.includes("Local Anvil")&&document.body.getAttribute("aria-busy")!=="true");
 await page.locator("#points-refresh").click();
 await page.waitForFunction(()=>document.querySelector("#points-balance").textContent==="100");
 assert.match(await page.locator("#points-counts").textContent(),/1 registrations/);
 assert.match(await page.locator("#points-policy").textContent(),/100 registration/);
 await page.locator("#accounts").selectOption({index:1});
 await page.waitForFunction(()=>document.querySelector("#points-balance").textContent==="25");
 assert.match(await page.locator("#points-counts").textContent(),/1 renewals/);
 assert.match(await page.locator("#points").textContent(),/Disabled/);
 await p.send("evm_mine",[]);
 await page.locator("#points-refresh").click();
 await page.waitForFunction(()=>document.querySelector("#points-status").textContent.includes("unavailable or stale"));
 assert.equal(await page.locator("#points-balance").textContent(),"—");
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.deepEqual(errors,[]);
 console.log("Points dashboard balances, account switching, stale-index rejection and mobile rendering passed.");
}finally{await browser.close();await p.destroy();}
