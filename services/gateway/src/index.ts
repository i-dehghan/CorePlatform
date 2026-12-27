import {
  All,
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  GatewayTimeoutException,
  Get,
  HttpException,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  Database,
  Permission,
  Principal,
  parse,
  type Actor,
} from "../../../packages/runtime/src/index.js";

const slug = z.string().regex(/^[a-z][a-z0-9-]{0,62}$/);
const version = z.coerce.number().int().min(1).max(10_000);
const revision = z.coerce.number().int().min(1).max(2_000_000_000);
const method = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const limit = z.number().int().min(1).max(10_000);
const upstreamDefinition = z
  .object({
    url: z.string().url().max(2048),
    organizations: z
      .array(
        z
          .string()
          .regex(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          ),
      )
      .min(1)
      .max(500),
    methods: z.array(method).min(1).max(5),
    timeoutMs: z.number().int().min(50).max(15_000).default(5_000),
    queryKeys: z
      .array(z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/))
      .max(32)
      .default([]),
  })
  .strict();
type Upstream = z.infer<typeof upstreamDefinition>;
const createRoute = z
  .object({
    key: slug,
    version: z.number().int().min(1).max(10_000),
    upstream: slug,
    method,
    enabled: z.boolean().default(true),
    requestsPerMinute: limit.default(60),
  })
  .strict();
const updateRoute = z
  .object({
    revision: z.number().int().min(1).max(2_000_000_000),
    upstream: slug.optional(),
    method: method.optional(),
    enabled: z.boolean().optional(),
    requestsPerMinute: limit.optional(),
  })
  .strict()
  .refine((x) => Object.keys(x).length > 1, "At least one change is required");
const page = z
  .object({
    offset: z.coerce.number().int().min(0).max(100_000).default(0),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();
const MAX_JSON_BYTES = 256 * 1024;

type Route = {
  key: string;
  version: number;
  upstream: string;
  method: z.infer<typeof method>;
  enabled: boolean;
  requestsPerMinute: number;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
};
const columns =
  'route_key AS key, version, upstream_key AS upstream, method, enabled, requests_per_minute AS "requestsPerMinute", revision, created_at AS "createdAt", updated_at AS "updatedAt"';

/** Operator controls the exact upstream URL, permitted methods, tenant grant and optional query keys. */
@Injectable()
class Upstreams {
  private readonly config: Readonly<Record<string, Upstream>>;
  constructor() {
    try {
      const entries = z
        .record(slug, upstreamDefinition)
        .parse(JSON.parse(process.env.GATEWAY_UPSTREAMS ?? "{}"));
      if (Object.keys(entries).length > 1000)
        throw new Error("Too many upstreams");
      for (const upstream of Object.values(entries)) {
        const url = new URL(upstream.url);
        const loopback =
          url.hostname === "127.0.0.1" || url.hostname === "[::1]";
        if (
          !(
            url.protocol === "https:" ||
            (process.env.NODE_ENV !== "production" &&
              url.protocol === "http:" &&
              loopback)
          ) ||
          url.username ||
          url.password ||
          url.search ||
          url.hash
        )
          throw new Error("Unsafe upstream URL");
        if (
          new Set(upstream.organizations).size !==
            upstream.organizations.length ||
          new Set(upstream.methods).size !== upstream.methods.length ||
          new Set(upstream.queryKeys).size !== upstream.queryKeys.length ||
          upstream.organizations.includes("*")
        )
          throw new Error("Invalid upstream grants");
      }
      this.config = Object.freeze(entries);
    } catch {
      throw new Error("Invalid GATEWAY_UPSTREAMS configuration");
    }
  }
  require(actor: Actor, upstream: string, verb: Route["method"]): Upstream {
    const found = Object.hasOwn(this.config, upstream)
      ? this.config[upstream]
      : undefined;
    if (
      !found ||
      !found.organizations.includes(actor.organizationId) ||
      !found.methods.includes(verb)
    )
      throw new ForbiddenException(
        "Upstream not authorized for this tenant or method",
      );
    return found;
  }
}

@Injectable()
class GatewayRoutes {
  constructor(
    private readonly db: Database,
    private readonly upstreams: Upstreams,
  ) {}
  async list(actor: Actor, q: z.infer<typeof page>) {
    const rows = await this.db.query<Route>(
      `SELECT ${columns} FROM gateway_routes WHERE organization_id=$1 ORDER BY route_key,version LIMIT $2 OFFSET $3`,
      [actor.organizationId, q.limit + 1, q.offset],
    );
    return {
      items: rows.slice(0, q.limit),
      nextOffset: rows.length > q.limit ? q.offset + q.limit : null,
    };
  }
  async get(actor: Actor, key: string, ver: number): Promise<Route> {
    const row = (
      await this.db.query<Route>(
        `SELECT ${columns} FROM gateway_routes WHERE organization_id=$1 AND route_key=$2 AND version=$3`,
        [actor.organizationId, key, ver],
      )
    )[0];
    if (!row) throw new NotFoundException("Route not found");
    return row;
  }
  async create(actor: Actor, x: z.infer<typeof createRoute>) {
    this.upstreams.require(actor, x.upstream, x.method);
    const row = (
      await this.db.query<Route>(
        `INSERT INTO gateway_routes (organization_id,route_key,version,upstream_key,method,enabled,requests_per_minute) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING ${columns}`,
        [
          actor.organizationId,
          x.key,
          x.version,
          x.upstream,
          x.method,
          x.enabled,
          x.requestsPerMinute,
        ],
      )
    )[0];
    if (!row) throw new ConflictException("Route version already exists");
    return row;
  }
  async update(
    actor: Actor,
    key: string,
    ver: number,
    x: z.infer<typeof updateRoute>,
  ) {
    const existing = await this.get(actor, key, ver);
    if (existing.revision !== x.revision)
      throw new ConflictException("Route revision changed");
    const upstream = x.upstream ?? existing.upstream;
    const verb = x.method ?? existing.method;
    // Deactivation must remain possible when an operator has removed an upstream grant.
    if ((x.enabled ?? existing.enabled) || x.upstream || x.method)
      this.upstreams.require(actor, upstream, verb);
    const row = (
      await this.db.query<Route>(
        `UPDATE gateway_routes SET upstream_key=$5,method=$6,enabled=$7,requests_per_minute=$8,revision=revision+1,updated_at=now() WHERE organization_id=$1 AND route_key=$2 AND version=$3 AND revision=$4 RETURNING ${columns}`,
        [
          actor.organizationId,
          key,
          ver,
          x.revision,
          upstream,
          verb,
          x.enabled ?? existing.enabled,
          x.requestsPerMinute ?? existing.requestsPerMinute,
        ],
      )
    )[0];
    if (!row) throw new ConflictException("Route revision changed");
    return row;
  }
  async claim(actor: Actor, key: string, ver: number, verb: string) {
    return this.db.tx(async (q) => {
      const route = (
        await q.query<Route>(
          `SELECT ${columns} FROM gateway_routes WHERE organization_id=$1 AND route_key=$2 AND version=$3 FOR UPDATE`,
          [actor.organizationId, key, ver],
        )
      )[0];
      if (!route?.enabled) throw new NotFoundException("Route not found");
      if (route.method !== verb)
        throw new HttpException("Method not allowed", 405);
      const upstream = this.upstreams.require(
        actor,
        route.upstream,
        route.method,
      );
      const admitted = await q.query(
        `INSERT INTO gateway_rate_windows (organization_id,route_key,version,window_start,request_count) VALUES ($1,$2,$3,date_trunc('minute',CURRENT_TIMESTAMP),1)
      ON CONFLICT (organization_id,route_key,version) DO UPDATE SET window_start=EXCLUDED.window_start, request_count=CASE WHEN gateway_rate_windows.window_start=EXCLUDED.window_start THEN gateway_rate_windows.request_count+1 ELSE 1 END
      WHERE gateway_rate_windows.window_start<>EXCLUDED.window_start OR gateway_rate_windows.request_count<$4 RETURNING request_count`,
        [actor.organizationId, key, ver, route.requestsPerMinute],
      );
      if (!admitted.length) throw new HttpException("Rate limit exceeded", 429);
      return { route, upstream };
    });
  }
}

function targetUrl(upstream: Upstream, originalUrl: string) {
  const target = new URL(upstream.url);
  const raw = originalUrl.includes("?")
    ? originalUrl.slice(originalUrl.indexOf("?") + 1)
    : "";
  if (raw.length > 4096) throw new BadRequestException("Query string too long");
  const used = new Set<string>();
  for (const [name, value] of new URLSearchParams(raw)) {
    if (
      !upstream.queryKeys.includes(name) ||
      used.has(name) ||
      value.length > 1024
    )
      throw new BadRequestException("Query parameter not allowed");
    target.searchParams.append(name, value);
    used.add(name);
  }
  return target;
}

async function jsonResponse(response: globalThis.Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) return undefined;
  if (
    !/^application\/(?:[A-Za-z0-9.+-]+\+)?json(?:\s*;|$)/i.test(
      response.headers.get("content-type") ?? "",
    )
  ) {
    await response.body?.cancel();
    throw new BadGatewayException("Upstream did not return JSON");
  }
  const declared = response.headers.get("content-length");
  if (declared && Number(declared) > MAX_JSON_BYTES) {
    await response.body?.cancel();
    throw new BadGatewayException("Upstream response too large");
  }
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  if (reader) {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > MAX_JSON_BYTES) {
          await reader.cancel();
          throw new BadGatewayException("Upstream response too large");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new BadGatewayException("Invalid upstream response");
  }
}

@Controller("api/v1/gateway")
class GatewayController {
  constructor(private readonly routes: GatewayRoutes) {}
  @Get("routes")
  @Permission("gateway.read")
  list(@Principal() actor: Actor, @Query() query: unknown) {
    return this.routes.list(actor, parse(page, query));
  }
  @Get("routes/:key/:version")
  @Permission("gateway.read")
  get(
    @Principal() actor: Actor,
    @Param("key") key: string,
    @Param("version") ver: string,
  ) {
    return this.routes.get(actor, parse(slug, key), parse(version, ver));
  }
  @Post("routes")
  @Permission("gateway.write")
  create(@Principal() actor: Actor, @Body() body: unknown) {
    return this.routes.create(actor, parse(createRoute, body));
  }
  @Patch("routes/:key/:version")
  @Permission("gateway.write")
  update(
    @Principal() actor: Actor,
    @Param("key") key: string,
    @Param("version") ver: string,
    @Body() body: unknown,
  ) {
    return this.routes.update(
      actor,
      parse(slug, key),
      parse(version, ver),
      parse(updateRoute, body),
    );
  }
  @Delete("routes/:key/:version")
  @Permission("gateway.write")
  deactivate(
    @Principal() actor: Actor,
    @Param("key") key: string,
    @Param("version") ver: string,
    @Query("revision") rev: unknown,
  ) {
    return this.routes.update(actor, parse(slug, key), parse(version, ver), {
      revision: parse(revision, rev),
      enabled: false,
    });
  }
  @All("proxy/:key/:version")
  @Permission("gateway.invoke")
  async proxy(
    @Principal() actor: Actor,
    @Param("key") key: string,
    @Param("version") ver: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const routeKey = parse(slug, key),
      routeVersion = parse(version, ver);
    let body: string | undefined;
    if (
      req.body !== undefined &&
      req.body !== null &&
      (typeof req.body !== "object" || Object.keys(req.body).length > 0)
    ) {
      if (req.method === "GET")
        throw new BadRequestException("GET body is not supported");
      if (!req.is("application/json"))
        throw new BadRequestException("Only JSON request bodies are supported");
      body = JSON.stringify(req.body);
      if (Buffer.byteLength(body) > MAX_JSON_BYTES)
        throw new HttpException("Request too large", 413);
    } else if (
      Number(req.get("content-length") ?? 0) > 0 ||
      req.get("transfer-encoding")
    ) {
      if (req.method === "GET" || !req.is("application/json"))
        throw new BadRequestException("Only JSON request bodies are supported");
      if (req.body !== undefined) body = JSON.stringify(req.body);
    }
    const admitted = await this.routes
      .claim(actor, routeKey, routeVersion, req.method)
      .catch((error) => {
        if (error instanceof HttpException && error.getStatus() === 429)
          res.setHeader("Retry-After", "60");
        throw error;
      });
    const { route, upstream } = admitted;
    const url = targetUrl(upstream, req.originalUrl);
    const signal = AbortSignal.timeout(upstream.timeoutMs);
    // Never forward cookies, client-supplied identity headers, bearer tokens or upstream redirects.
    const requestId = randomUUID();
    res.setHeader("X-Request-Id", requestId);
    const headers: Record<string, string> = {
      accept: "application/json",
      "x-request-id": requestId,
    };
    if (body !== undefined) headers["content-type"] = "application/json";
    try {
      const r = await fetch(url, {
        method: route.method,
        headers,
        body,
        redirect: "manual",
        signal,
        credentials: "omit",
      });
      if (r.status >= 300 && r.status < 400) {
        await r.body?.cancel();
        throw new BadGatewayException("Upstream redirects are not permitted");
      }
      const data = await jsonResponse(r);
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      if (data === undefined) {
        res.status(r.status).end();
        return;
      }
      res.status(r.status).json(data);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (signal.aborted)
        throw new GatewayTimeoutException("Upstream timed out");
      throw new BadGatewayException("Upstream unavailable");
    }
  }
}

@Module({
  controllers: [GatewayController],
  providers: [GatewayRoutes, Upstreams],
})
export class GatewayModule {}
export const service = {
  name: "gateway",
  module: GatewayModule,
  schema: `
CREATE TABLE IF NOT EXISTS gateway_routes (
 organization_id TEXT NOT NULL, route_key TEXT NOT NULL, version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 10000),
 upstream_key TEXT NOT NULL,method TEXT NOT NULL CHECK(method IN ('GET','POST','PUT','PATCH','DELETE')),
 enabled BOOLEAN NOT NULL DEFAULT true,requests_per_minute INTEGER NOT NULL CHECK(requests_per_minute BETWEEN 1 AND 10000),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,route_key,version)
);
CREATE TABLE IF NOT EXISTS gateway_rate_windows (
 organization_id TEXT NOT NULL,route_key TEXT NOT NULL,version INTEGER NOT NULL,window_start TIMESTAMPTZ NOT NULL,
 request_count INTEGER NOT NULL CHECK(request_count>0),PRIMARY KEY(organization_id,route_key,version),
 FOREIGN KEY(organization_id,route_key,version) REFERENCES gateway_routes(organization_id,route_key,version)
);
`,
};
