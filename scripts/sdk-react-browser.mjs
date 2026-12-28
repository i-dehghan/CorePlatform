import {build} from "vite";
import {chromium} from "playwright-core";
import {createServer} from "node:http";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {once} from "node:events";
import assert from "node:assert/strict";
const out=await mkdtemp(join(tmpdir(),"core-react-sdk-"));let server,browser,reads=0,deny=false;
const tickets=[],seen=[];
try{
 await build({root:resolve("examples/react-sdk"),build:{outDir:out,emptyOutDir:true},logLevel:"warn"});
 server=createServer(async(req,res)=>{
  const path=new URL(req.url,"http://127.0.0.1").pathname;
  if(path.startsWith("/bff/api/")){
   seen.push(req.headers);
   const send=(status,value)=>{res.writeHead(status,{"content-type":"application/json","cache-control":"no-store"});res.end(JSON.stringify(value));};
   if(path==="/bff/api/ticketing/tickets"&&req.method==="GET"){
    const call=++reads,denied=deny;await new Promise(r=>setTimeout(r,call===3?600:50));
    return denied?send(401,{title:"secret context"}):send(200,{items:[...tickets,{id:"fixture-"+call,title:"Fixture "+call,status:"open"}],nextCursor:null});
   }
   if(path==="/bff/api/ticketing/tickets"&&req.method==="POST"){
    if(req.headers.origin!=="http://127.0.0.1:"+server.address().port)return send(403,{});
    let raw="";for await(const chunk of req)raw+=chunk;
    const input=JSON.parse(raw),ticket={id:"created",title:input.title,status:"open"};tickets.push(ticket);return send(201,{ticket,duplicate:false});
   }
   if(path==="/bff/api/events/records")return send(200,{items:[{eventId:"1",type:"fixture.created"}],nextCursor:null});
   if(path==="/bff/api/configuration/products")return send(200,{items:[{product:"fixture-product",environment:"sandbox",resource:"fixture-config"}]});
   return send(404,{});
  }
  try{const data=await readFile(path==="/"?join(out,"index.html"):join(out,path));res.writeHead(200,{"content-type":path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":"text/html"});res.end(data);}catch{res.writeHead(404);res.end();}
 });
 server.listen(0,"127.0.0.1");await once(server,"listening");
 browser=await chromium.launch({executablePath:process.env.WCP_BROWSER_EXECUTABLE||undefined,headless:true,args:["--no-sandbox"]});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto("http://127.0.0.1:"+server.address().port);
 await page.getByText("Fixture 1",{exact:true}).waitFor();await page.getByText("fixture.created",{exact:true}).waitFor();await page.getByText("fixture-product",{exact:true}).waitFor();
 await page.getByLabel("عنوان").fill("SDK test ticket");await page.getByLabel("شرح درخواست").fill("Synthetic request");await page.getByRole("button",{name:"ثبت",exact:true}).click();
 await page.getByText("SDK test ticket",{exact:true}).waitFor();
 await page.getByText("Fixture 2",{exact:true}).waitFor();
 await Promise.all([page.waitForRequest(r=>r.url().includes("/tickets?")),page.getByRole("button",{name:"بروزرسانی تیکت‌ها"}).click()]);
 await page.getByRole("button",{name:"تغییر نشست"}).click();await page.getByText("Fixture 4",{exact:true}).waitFor();
 assert.equal(await page.getByText("Fixture 3",{exact:true}).count(),0);
 await page.getByRole("button",{name:"تغییر رنگ"}).click();
 assert.equal(await page.locator("main").evaluate(e=>e.style.getPropertyValue("--accent")),"#155e75");
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:join(tmpdir(),"core-react-sdk-mobile.png"),fullPage:true});
 deny=true;await page.getByRole("button",{name:"بروزرسانی تیکت‌ها"}).click();await page.getByRole("alert").waitFor();
 assert.equal(seen.some(x=>x.authorization||x["x-imbria-resource"]),false);
 assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 console.log("Core React SDK real Chromium: multi-service Configuration/Event/Ticket read, ticket mutation, Origin, scope invalidation, RTL/mobile, theme, error/no central token PASS");
}finally{await browser?.close();if(server){server.closeAllConnections();server.close();}await rm(out,{recursive:true,force:true});}
