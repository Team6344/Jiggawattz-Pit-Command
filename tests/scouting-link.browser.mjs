import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const origin="https://appassets.androidplatform.net",dist=resolve("dist");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
try{
 const context=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true});
 await context.route("**/*",async route=>{const u=new URL(route.request().url());if(u.origin!==origin||!u.pathname.startsWith("/app/"))return route.abort();const path=resolve(dist,"."+u.pathname.slice(4));if(!path.startsWith(dist+sep))return route.abort();try{return route.fulfill({body:await readFile(path),contentType:types[extname(path)]||"application/octet-stream"});}catch{return route.fulfill({status:404,body:""});}});
 const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));await page.goto(origin+"/app/index.html");
 await page.waitForFunction(()=>window.PitCommandBackup);
 await page.evaluate(()=>{const channel=new MessageChannel();window.legacyBridgeReplies=[];channel.port1.onmessage=e=>window.legacyBridgeReplies.push(e.data);channel.port1.start();window.postMessage("jiggagrid:scout-link",window.location.origin,[channel.port2]);channel.port1.postMessage(JSON.stringify({kind:"command",id:1,token:"legacy",action:"begin",eventCode:"2026TEST",peer:"00:11:22:33:44:55",bonded:true}));});
 await page.waitForTimeout(350);assert.deepEqual(await page.evaluate(()=>window.legacyBridgeReplies),[]);
 await page.evaluate(()=>window.JiggaGridOpenSettings("connections"));
 assert.equal(await page.locator("#scoutLinkSection,#startScoutLink,#stopScoutLink").count(),0);
 const java=await readFile("android/src/org/team6344/pitcommand/MainActivity.java","utf8");
 assert.doesNotMatch(java,/ScoutBridgeClient|jiggagrid:scout-link/);
 assert.match(java,/if\("scout-start".equals\(action\)\|\|"scout-stop".equals\(action\)\)\{publishNativeSettings\("Live Scout connection is unavailable[^;]+;return;\}/);
 assert.deepEqual(errors,[]);console.log("Legacy Scout bridge port ignored and native transport entry points removed.");
}finally{await browser.close();}
