import type {Actor} from "../../../../packages/runtime/src/contracts.js";
import type {Scope,Environment,SecretContext,WrappedKey,WriteInput,RewrapInput,SecretMetadata,SecretValue} from "../domain/vault.js";
export type ListPage={limit:number;after?:string};
export type VersionPage={limit:number;after?:number};
export type ResultPage<T,C>={items:T[];nextCursor:C|null};
export abstract class VaultScopeRegistry {
 abstract find(org:string,p:string,e:Environment):Scope|undefined;
 abstract list(org:string):Scope[];
}
export abstract class EnvelopeKeyManager {
 abstract activeKeyId():string;
 abstract wrap(dek:Buffer,context:SecretContext):Promise<WrappedKey>;
 abstract unwrap(wrapped:WrappedKey,context:SecretContext):Promise<Buffer>;
}
export abstract class VaultStore {
 abstract list(s:Scope,p:ListPage):Promise<ResultPage<SecretMetadata,string>>;
 abstract versions(s:Scope,key:string,p:VersionPage):Promise<ResultPage<SecretMetadata,number>>;
 abstract write(a:Actor,s:Scope,key:string,input:WriteInput):Promise<SecretMetadata>;
 abstract read(a:Actor,s:Scope,key:string):Promise<SecretValue>;
 abstract rewrap(a:Actor,s:Scope,key:string,version:number,input:RewrapInput):Promise<SecretMetadata>;
}
