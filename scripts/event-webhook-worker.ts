import { Database } from "../packages/runtime/src/index.js";
import { service } from "../services/events/src/index.js";
import { registryFromEnv,SigningRegistry } from "../services/events/src/infrastructure/webhook-config.js";
import { createWebhookWorker } from "../services/events/src/infrastructure/worker.js";

if(process.env.NODE_ENV==="production"||!process.env.DATABASE_URL||process.env.WCP_EVENT_WEBHOOK_ENABLED!=="1")
 throw Error("Explicit nonproduction webhook opt-in and dedicated event database required");
let db:Database|undefined;
let stopping=false;
for(const sig of ["SIGINT","SIGTERM"] as const)process.on(sig,()=>{stopping=true;});
try{
 const endpoints=registryFromEnv(),keys=new SigningRegistry(JSON.parse(process.env.WCP_EVENT_SIGNING_KEYS??"[]"),endpoints);
 db=new Database({name:"events",databaseUrl:process.env.DATABASE_URL});
 await db.migrate(service.name,service.schema);
 const worker=createWebhookWorker(db,endpoints,keys);
 while(!stopping){
  try{await worker.tick();}catch{console.warn("Event webhook dispatch temporarily unavailable");}
  await new Promise(resolve=>setTimeout(resolve,500));
 }
}catch{
 // Configuration errors may contain supplied key material; never surface raw parsing errors.
 throw Error("Event webhook worker initialization failed");
}finally{await db?.onModuleDestroy();}
