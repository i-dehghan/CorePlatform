import {createContext,createElement,useContext,useMemo,useState,useEffect,useRef,useCallback,type ReactNode} from "react";
import {createCoreBffClient,type CoreBffOptions,type CoreBffClient} from "./bff.js";

export interface CoreTheme{direction?:"rtl"|"ltr";locale?:string;accentColor?:string;density?:"compact"|"comfortable"}
const Context=createContext<{client:CoreBffClient;scopeKey:string;theme?:CoreTheme}|null>(null);
export function CorePlatformProvider({children,origin,timeoutMs,transport,scopeKey,theme}:CoreBffOptions&{children?:ReactNode;scopeKey:string;theme?:CoreTheme}){
 const client=useMemo(()=>createCoreBffClient({origin,timeoutMs,transport}),[origin,timeoutMs,transport,scopeKey]);
 const value=useMemo(()=>({client,scopeKey,theme}),[client,scopeKey,theme]);
 return createElement(Context.Provider,{value},children);
}
export function useCorePlatform(){const ctx=useContext(Context);if(!ctx)throw Error("CorePlatformProvider required");return ctx;}
interface Result<T>{data:T|undefined;error:unknown;loading:boolean}
export function useCoreQuery<T>(query:(client:CoreBffClient,signal:AbortSignal)=>Promise<T>,dependencyKey:string,enabled=true){
 const {client,scopeKey}=useCorePlatform(),reference=useRef(query);reference.current=query;
 const [revision,reload]=useState(0);
 const key=useMemo(()=>({client,scopeKey,dependencyKey,revision,enabled}),[client,scopeKey,dependencyKey,revision,enabled]);
 const [result,setResult]=useState<(Result<T>&{key:typeof key})|null>(null);
 useEffect(()=>{
  if(!enabled)return;const controller=new AbortController();
  Promise.resolve().then(()=>reference.current(client,controller.signal)).then(
   data=>{if(!controller.signal.aborted)setResult({key,data,error:undefined,loading:false});},
   error=>{if(!controller.signal.aborted)setResult({key,data:undefined,error,loading:false});});
  return()=>controller.abort();
 },[key]);
 return {...(result?.key===key?result:{data:undefined,error:undefined,loading:enabled}),reload:()=>reload(v=>v+1)};
}
export function useCoreMutation<I,T>(mutation:(client:CoreBffClient,input:I,signal:AbortSignal)=>Promise<T>){
 const {client}=useCorePlatform(),reference=useRef(mutation);reference.current=mutation;
 const running=useRef<AbortController|null>(null),[result,setResult]=useState<(Result<T>&{client:CoreBffClient})|null>(null);
 useEffect(()=>()=>{running.current?.abort();running.current=null;},[client]);
 const run=useCallback(async(input:I)=>{
  if(running.current)throw Error("Mutation already running");
  const controller=new AbortController();running.current=controller;setResult({client,data:undefined,error:undefined,loading:true});
  try{const data=await reference.current(client,input,controller.signal);if(controller.signal.aborted)throw Error("Mutation cancelled");setResult({client,data,error:undefined,loading:false});return data;}
  catch(error){if(!controller.signal.aborted)setResult({client,data:undefined,error,loading:false});throw error;}
  finally{if(running.current===controller)running.current=null;}
 },[client]);
 return {...(result?.client===client?result:{data:undefined,error:undefined,loading:false}),run,cancel:()=>{running.current?.abort();running.current=null;setResult(null);}};
}

/** Metadata only; session/scope changes abort and discard stale responses. */
export function useVaultMetadataScopes(){return useCoreQuery((sdk,signal)=>sdk.vaultMetadata.products(signal),"vault-metadata-scopes");}
