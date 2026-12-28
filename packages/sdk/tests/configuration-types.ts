import type { ConfigurationClient } from "../src/index.js";
// Compile-only contract: exact setting types and environment enums.
declare const sdk: ConfigurationClient;
async function check() {
  const size: number = await sdk.valueOrDefault("erp", "sandbox", "page-size", "integer", 20);
  const flag: boolean = await sdk.isEnabled("erp", "dev", "new-ui", {subjectRef:"fixture"});
  void [size, flag];
  // @ts-expect-error integer configuration requires a numeric value
  await sdk.setSetting("erp","sandbox","page-size",{type:"integer",value:"20",enabled:true,expectedVersion:0,idempotencyKey:"x"});
  // @ts-expect-error invalid environment
  await sdk.evaluate("erp","prod","new-ui");
  // @ts-expect-error typed fallback cannot be a different value type
  await sdk.valueOrDefault("erp","sandbox","page-size","integer","twenty");
}
void check;
