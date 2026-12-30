/** Framework-independent server-side fetch adapter. Provide an Imbria token
 * obtained through OAuth, not a password or a shared signing secret. */
export class CorePlatformError extends Error {
  constructor(
    public status: number,
    public requestId: string | null,
  ) {
    super(`CorePlatform request failed (${status})`);
    this.name = "CorePlatformError";
  }
}
export interface ClientOptions {
  baseUrl: string;
  resource: string;
  token: () => Promise<string>;
  timeoutMs?: number;
  allowLoopbackHttp?: boolean;
}
export class CorePlatformClient {
  private base: URL;
  constructor(private config: ClientOptions) {
    if (typeof window !== "undefined") throw new Error("CorePlatformClient is server-only");
    this.base = new URL(config.baseUrl);
    const b = this.base;
    if (
      b.username ||
      b.password ||
      b.search ||
      b.hash ||
      b.pathname !== "/" ||
      (b.protocol !== "https:" &&
        !(
          config.allowLoopbackHttp &&
          b.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(b.hostname)
        ))
    )
      throw new Error("Invalid trusted service base URL");
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(config.resource))
      throw new Error("Invalid registered resource");
    if (
      config.timeoutMs !== undefined &&
      (!Number.isInteger(config.timeoutMs) ||
        config.timeoutMs < 100 ||
        config.timeoutMs > 30000)
    )
      throw new Error("Invalid timeout");
  }
  async json<T = unknown>(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    if (
      !path.startsWith("/api/v1/") ||
      path.includes("\\") ||
      path.includes("#") ||
      path.includes("..")
    )
      throw new Error("Invalid service API path");
    const url = new URL(path, this.base);
    if (url.origin !== this.base.origin || !url.pathname.startsWith("/api/v1/"))
      throw new Error("Invalid service API path");
    const token = await this.config.token();
    if (!/^[A-Za-z0-9._~-]{1,2048}$/.test(token))
      throw new Error("Invalid bearer access token");
    const response = await fetch(url, {
      method,
      headers: {
        authorization: "Bearer " + token,
        "x-imbria-resource": this.config.resource,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(this.config.timeoutMs ?? 8000)]) : AbortSignal.timeout(this.config.timeoutMs ?? 8000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new CorePlatformError(
        response.status,
        response.headers.get("x-request-id"),
      );
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }
}

export {
  ConfigurationClient,
  type ConfigurationEnvironment,type ConfigurationChangeStatus,type ConfigurationRollback,type FlagContext,type FlagChange,
  type FlagDefinition,type FlagEvaluation,type FlagRevision,type SettingChange,type SettingDefinition,
  type SettingRevision,type SettingTypes,type SettingValue,type ProductEnvironment,
} from "./configuration.js";
