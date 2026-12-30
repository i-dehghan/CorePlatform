import { Database } from "../packages/runtime/src/index.js";
import { service } from "../services/configuration/src/index.js";
import { EnvironmentChangeRoutes } from "../services/configuration/src/infrastructure/change-event-routes.js";
import { EnvironmentProductRegistry } from "../services/configuration/src/infrastructure/product-registry.js";
import { createChangeEventWorker } from "../services/configuration/src/infrastructure/change-event-worker.js";

if(process.env.NODE_ENV==="production"||!process.env.DATABASE_URL||!process.env.IMBRIA_ISSUER||
   !process.env.WCP_CONFIG_EVENT_ROUTES||!process.env.WCP_CONFIG_EVENT_SECRETS)
 throw Error("Dedicated nonproduction configuration DB and explicit event route credentials required");
const db=new Database({name:"configuration",databaseUrl:process.env.DATABASE_URL});
let stopping=false;
for(const sig of ["SIGINT","SIGTERM"] as const)process.on(sig,()=>{stopping=true;});
try{
 const routes=new EnvironmentChangeRoutes(new EnvironmentProductRegistry());
 const worker=createChangeEventWorker(db,routes,JSON.parse(process.env.WCP_CONFIG_EVENT_SECRETS));
 await db.migrate(service.name,service.schema);
 while(!stopping){
  try{await worker.tick();}catch{console.warn("Configuration event outbox temporarily unavailable");}
  await new Promise(resolve=>setTimeout(resolve,1000));
 }
}catch{
 // Do not emit parsing errors or operator-supplied secrets.
 throw Error("Configuration event worker initialization failed");
}finally{await db.onModuleDestroy();}
