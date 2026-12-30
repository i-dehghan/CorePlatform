import type { Actor } from "../../../../packages/runtime/src/contracts.js";
import type { Change,Kind,Revision,RollbackInput,Scope,Environment } from "../domain/configuration.js";

export type ListPage={limit:number;after?:string};
export type HistoryPage={limit:number;after?:number};
export type ResultPage<T,C>={items:T[];nextCursor:C|null};
export abstract class ProductScopeRegistry {
 abstract find(organizationId:string,product:string,environment:Environment):Scope|undefined;
 abstract list(organizationId:string):Scope[];
}
export type ChangeStatus={product:string;environment:Environment;enabled:boolean;counts:{pending:number;leased:number;delivered:number;dead:number}};
export abstract class ConfigurationStore {
 abstract changeStatus(scope:Scope):Promise<ChangeStatus>;
 abstract current(scope:Scope,kind:Kind,key:string):Promise<Revision|undefined>;
 abstract list(scope:Scope,kind:Kind,page:ListPage):Promise<ResultPage<Revision,string>>;
 abstract history(scope:Scope,kind:Kind,key:string,page:HistoryPage):Promise<ResultPage<Revision,number>>;
 abstract set(actor:Actor,scope:Scope,kind:Kind,key:string,input:Change):Promise<Revision>;
 abstract rollback(actor:Actor,scope:Scope,kind:Kind,key:string,input:RollbackInput):Promise<Revision>;
}
