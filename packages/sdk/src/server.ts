import {CorePlatformClient,type ClientOptions} from "./index.js";
import {capabilityFeatures,type ServiceName,type FeatureTransport} from "./features.js";
export { CorePlatformClient,CorePlatformError } from "./index.js";
export { type CapabilityClient } from "./features.js";
/** Explicit config per registered resource; never reuse an arbitrary token for another service. */
export function createCapabilityClient(resources:Partial<Record<ServiceName,ClientOptions>>){
 if(typeof window!=="undefined")throw new Error("Server SDK is not available in a browser");
 const clients=new Map<ServiceName,CorePlatformClient>();
 for(const [name,opts] of Object.entries(resources))if(opts)clients.set(name as ServiceName,new CorePlatformClient(opts));
 const transport:FeatureTransport={json(service,method,path,body,signal){
  const client=clients.get(service);if(!client)throw new Error("Service not configured: "+service);
  return client.json(method,path,body,signal);
 }};
 return capabilityFeatures(transport);
}

// Vault is deliberately excluded from the generic browser/BFF transport.
export {VaultClient,type VaultEnvironment,type VaultMetadata,type VaultValue,type VaultWrite} from "./vault.js";
