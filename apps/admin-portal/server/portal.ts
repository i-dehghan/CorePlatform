import {metadataQuery,projectVaultMetadata} from "../../../packages/sdk/src/vault-metadata.js";
import express, { type Request, type Response } from "express";
import helmet from "helmet";
import * as oidc from "openid-client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
export const names = [
  "notification",
  "gateway",
  "files",
  "audit",
  "workflow",
  "payment",
  "billing",
  "ticketing",
  "events",
  "configuration",
  "vault",
] as const;
type Name = (typeof names)[number];
const resource = z
  .object({
    clientId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
    clientSecret: z.string().min(24),
    baseUrl: z.string().url(),
  })
  .strict();
const tenant = z
  .object({
    id: z.string().uuid(),
    label: z.string().min(1).max(80),
    services: z.partialRecord(z.enum(names), resource),
  })
  .strict();
const cfg = z
  .object({
    issuer: z.string().url(),
    origin: z.string().url(),
    tenants: z.array(tenant).min(1).max(50),
    production: z.boolean().default(false),
    staticDir: z.string().default("apps/admin-portal/dist"),
  })
  .strict();
export type PortalConfig = z.input<typeof cfg>;
type Resource = z.infer<typeof resource>;
type Tenant = z.infer<typeof tenant>;
type Access = { token: string; expires: number; permissions: string[] };
type Session = {
  tenant: string;
  subject: string;
  name: string;
  expires: number;
  access: Partial<Record<Name, Access>>;
};
type Pending = {
  tenant: string;
  service: Name;
  prior?: string;
  state: string;
  verifier: string;
  nonce: string;
  expires: number;
};
const now = () => Math.floor(Date.now() / 1000),
  safeId = /^[A-Za-z0-9_-]{20,128}$/;
function cookie(req: Request, key: string) {
  const v = req.headers.cookie
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(key + "="))
    ?.slice(key.length + 1);
  return v && safeId.test(v) ? v : undefined;
}
function trusted(url: string, production: boolean, path: string) {
  const u = new URL(url);
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== path ||
    (u.protocol !== "https:" &&
      (production ||
        u.protocol !== "http:" ||
        !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)))
  )
    throw Error("Untrusted configured URL");
  return u;
}
function bounded<T extends { expires: number }>(map: Map<string, T>) {
  for (const [k, v] of map) if (v.expires <= now()) map.delete(k);
  return map.size < 1000;
}
function nameOf(s: string): s is Name {
  return names.includes(s as Name);
}
const allowed = new Map<Name, Array<{ pattern: RegExp; methods: string[] }>>();
for (const name of names) {
  if(name==="vault")continue; // Explicit metadata-only routes, never generated from the full Vault API.
  const spec = JSON.parse(
    readFileSync(resolve("docs/openapi", name + ".json"), "utf8"),
  );
  allowed.set(
    name,
    Object.entries(spec.paths)
      .filter(([p]) => p.startsWith("/api/v1/"))
      .map(([p, v]) => ({
        pattern: new RegExp(
          "^" +
            p
              .split("/")
              .map((s) =>
                s.startsWith("{")
                  ? "[A-Za-z0-9._~-]{1,160}"
                  : s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
              )
              .join("/") +
            "$",
        ),
        methods: Object.keys(v as object).map((m) => m.toUpperCase()),
      })),
  );
}
export function createPortal(input: PortalConfig) {
  const config = cfg.parse(input),
    issuer = trusted(config.issuer, config.production, "/oidc"),
    origin = trusted(config.origin, config.production, "/").origin;
  const tenantMap = new Map<string, Tenant>(),
    registered = new Set<string>();
  for (const t of config.tenants) {
    if (config.production && t.services.vault) throw Error("Vault portal is nonproduction only");
    if (tenantMap.has(t.id)) throw Error("Duplicate tenant");
    tenantMap.set(t.id, t);
    for (const r of Object.values(t.services)) {
      if (registered.has(r.clientId)) throw Error("Duplicate resource client");
      registered.add(r.clientId);
      trusted(r.baseUrl, config.production, "/");
    }
  }
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'"],
          scriptSrc: ["'self'"],
          fontSrc: ["'self'"],
          imgSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: config.production ? [] : null,
        },
      },
      strictTransportSecurity: config.production ? undefined : false,
    }),
  );
  app.use("/bff", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "512kb" }));
  const sessions = new Map<string, Session>(),
    pending = new Map<string, Pending>(),
    discovery = new Map<string, Promise<oidc.Configuration>>();
  const opts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: config.production,
    path: "/",
  };
  const sid = (req: Request) => cookie(req, "wcp.sid");
  const current = (req: Request) => {
    bounded(sessions);
    const id = sid(req);
    return id ? sessions.get(id) : undefined;
  };
  const cleanup = (req: Request, res: Response) => {
    const a = sid(req),
      b = cookie(req, "wcp.flow");
    if (a) sessions.delete(a);
    if (b) pending.delete(b);
    res.clearCookie("wcp.sid", opts);
    res.clearCookie("wcp.flow", opts);
  };
  const callback = origin + "/bff/callback";
  const discover = (r: Resource) => {
    let existing = discovery.get(r.clientId);
    if (existing) return existing;
    existing = oidc
      .discovery(
        issuer,
        r.clientId,
        {
          client_secret: r.clientSecret,
          token_endpoint_auth_method: "client_secret_basic",
        },
        oidc.ClientSecretBasic(r.clientSecret),
        {
          execute: [
            oidc.enableNonRepudiationChecks,
            ...(issuer.protocol === "http:"
              ? [oidc.allowInsecureRequests]
              : []),
          ],
          [oidc.customFetch]: (url, options) => {
            if (new URL(url).origin !== issuer.origin)
              throw Error("Unexpected identity origin");
            return fetch(url, { ...options, redirect: "error" } as RequestInit);
          },
        },
      )
      .then((c) => {
        c.timeout = 8;
        const meta = c.serverMetadata();
        for (const endpoint of [
          meta.authorization_endpoint,
          meta.token_endpoint,
          meta.jwks_uri,
        ])
          if (!endpoint || new URL(endpoint).origin !== issuer.origin)
            throw Error("Unexpected identity endpoint");
        return c;
      })
      .catch((e) => {
        discovery.delete(r.clientId);
        throw e;
      });
    discovery.set(r.clientId, existing);
    return existing;
  };
  app.get("/health/live", (_req, res) =>
    res.json({ status: "ok", service: "admin-portal" }),
  );
  app.get("/bff/session", (req, res) => {
    const s = current(req);
    const enabled = config.tenants.map((t) => ({
      id: t.id,
      label: t.label,
      services: Object.keys(t.services),
    }));
    res.json({
      tenants: enabled,
      session: s
        ? {
            tenant: s.tenant,
            name: s.name,
            connected: Object.fromEntries(
              Object.entries(s.access)
                .filter(([, v]) => v.expires > now())
                .map(([k, v]) => [
                  k,
                  { permissions: v.permissions, expires: v.expires },
                ]),
            ),
          }
        : null,
    });
  });
  app.get("/bff/connect/:tenant/:service", async (req, res) => {
    const t = tenantMap.get(req.params.tenant),
      service = req.params.service;
    if (!t || !nameOf(service) || !t.services[service])
      return res.sendStatus(404);
    let s = current(req),
      prior = sid(req),
      switched = !!s && s.tenant !== t.id;
    if (switched) {
      cleanup(req, res);
      prior = undefined;
      s = undefined;
    }
    const old = cookie(req, "wcp.flow");
    if (old) pending.delete(old);
    if (!bounded(pending)) return res.sendStatus(429);
    try {
      const c = await discover(t.services[service]);
      const key = oidc.randomState(),
        state = oidc.randomState(),
        verifier = oidc.randomPKCECodeVerifier(),
        nonce = oidc.randomNonce();
      pending.set(key, {
        tenant: t.id,
        service,
        prior: s ? prior : undefined,
        state,
        verifier,
        nonce,
        expires: now() + 300,
      });
      res.cookie("wcp.flow", key, { ...opts, maxAge: 300000 });
      const url = oidc.buildAuthorizationUrl(c, {
        redirect_uri: callback,
        scope: "openid profile",
        state,
        nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
        ...(switched ? { prompt: "login" } : {}),
      });
      res.redirect(302, url.href);
    } catch {
      res.redirect("/?error=identity");
    }
  });
  app.get("/bff/callback", async (req, res) => {
    const key = cookie(req, "wcp.flow"),
      p = key ? pending.get(key) : undefined;
    if (key) pending.delete(key);
    res.clearCookie("wcp.flow", opts);
    if (
      !p ||
      p.expires <= now() ||
      req.query.state !== p.state ||
      (p.prior && sid(req) !== p.prior)
    )
      return res.redirect("/?error=state");
    const t = tenantMap.get(p.tenant),
      r = t?.services[p.service];
    if (!r) return res.redirect("/?error=config");
    try {
      const url = new URL(callback);
      url.search = new URL(req.originalUrl, origin).search;
      const result = await oidc.authorizationCodeGrant(await discover(r), url, {
        expectedState: p.state,
        expectedNonce: p.nonce,
        pkceCodeVerifier: p.verifier,
        idTokenExpected: true,
      });
      const claims = result.claims();
      if (!claims?.sub || !claims.exp || !result.access_token)
        throw Error("Invalid claims");
      const response = await fetch(new URL("/api/v1/profile", issuer), {
        headers: { authorization: "Bearer " + result.access_token },
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw Error("Profile denied");
      const ctx = (await response.json()) as any;
      if (
        ctx.issuer !== issuer.href ||
        ctx.subject !== claims.sub ||
        ctx.application !== r.clientId ||
        ctx.organizationId !== p.tenant ||
        !Number.isFinite(ctx.tokenExpiresAt) ||
        !Array.isArray(ctx.permissions) ||
        ctx.permissions.some((x: unknown) => typeof x !== "string")
      )
        throw Error("Identity context mismatch");
      const expires = Math.min(claims.exp, ctx.tokenExpiresAt, now() + 180);
      if (expires <= now() || !bounded(sessions)) throw Error("Session limit");
      const prev = p.prior ? sessions.get(p.prior) : undefined;
      if (
        p.prior &&
        (!prev || prev.subject !== claims.sub || prev.tenant !== p.tenant)
      ) {
        cleanup(req, res);
        throw Error("Account changed");
      }
      if (p.prior) sessions.delete(p.prior);
      const newKey = oidc.randomState();
      const access = {
        ...prev?.access,
        [p.service]: {
          token: result.access_token,
          expires,
          permissions: ctx.permissions,
        },
      };
      sessions.set(newKey, {
        tenant: p.tenant,
        subject: claims.sub,
        name: typeof ctx.name === "string" ? ctx.name.slice(0, 120) : "کاربر",
        expires: now() + 900,
        access,
      });
      res.cookie("wcp.sid", newKey, { ...opts, maxAge: 900000 });
      res.redirect("/#/" + p.service);
    } catch {
      res.redirect("/?error=login");
    }
  });
  app.post("/bff/logout", (req, res) => {
    if (req.get("origin") !== origin) return res.sendStatus(403);
    cleanup(req, res);
    res.status(204).end();
  });
  app.use("/bff/api/:service", async (req, res) => {
    const s = current(req),
      service = req.params.service;
    if (!s) return res.status(401).json({ title: "Sign in required" });
    if (!nameOf(service)) return res.sendStatus(404);
    const r = tenantMap.get(s.tenant)?.services[service],
      a = s.access[service];
    if (!r || !a || a.expires <= now())
      return res.status(401).json({ title: "Connect service again" });
    if (req.method !== "GET" && req.get("origin") !== origin)
      return res.sendStatus(403);
    const path = "/api/v1/" + service + (req.path === "/" ? "" : req.path);
    if(service==="vault"){
      if(req.method!=="GET"||!metadataQuery(path,new URL(req.url,origin).searchParams))return res.sendStatus(404);
      if(!a.permissions.includes("vault.metadata"))return res.sendStatus(403);
    }else if (
      path.includes("..") ||
      path.includes("%") ||
      !allowed
        .get(service)
        ?.some((x) => x.methods.includes(req.method) && x.pattern.test(path))
    )
      return res.sendStatus(404);
    const dest = new URL(path, r.baseUrl);
    dest.search = new URL(req.url, origin).search;
    try {
      const upstream = await fetch(dest, {
        method: req.method,
        headers: {
          authorization: "Bearer " + a.token,
          "x-imbria-resource": r.clientId,
          ...(req.method !== "GET" && req.method !== "DELETE"
            ? { "content-type": "application/json" }
            : {}),
        },
        body:
          req.method === "GET" || req.method === "DELETE"
            ? undefined
            : JSON.stringify(req.body ?? {}),
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
      if(service==="vault"&&!upstream.ok){await upstream.body?.cancel();return res.status(upstream.status).json({title:"Vault metadata unavailable"});}
      if (upstream.status === 204 && service!=="vault") return res.status(204).end();
      const type = upstream.headers.get("content-type") ?? "";
      const reader = upstream.body?.getReader();
      let size = 0;
      const chunks: Uint8Array[] = [];
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 1024 * 1024) {
            await reader.cancel();
            return res.status(502).json({ title: "Response too large" });
          }
          chunks.push(value);
        }
      }
      const bytes = Buffer.concat(chunks);
      res.status(upstream.status);
      const requestId = upstream.headers.get("x-request-id");
      if (requestId) res.set("X-Request-Id", requestId);
      if (
        type.startsWith("application/json") ||
        type.startsWith("application/problem+json")
      ) {
        try {
          const parsed = JSON.parse(bytes.toString("utf8"));
          if(service==="vault")return res.json(projectVaultMetadata(path,parsed,r.clientId));
          return res.json(parsed);
        } catch {
          return res.status(502).json({ title: "Invalid service response" });
        }
      }
      if (type.startsWith("application/octet-stream") && service === "files") {
        res.set({
          "Content-Type": "application/octet-stream",
          "Content-Disposition":
            /^attachment; filename="download"; filename\*=UTF-8''[A-Za-z0-9._%~-]{1,768}$/.test(
              upstream.headers.get("content-disposition") ?? "",
            )
              ? upstream.headers.get("content-disposition")!
              : 'attachment; filename="download"',
          "X-Content-Type-Options": "nosniff",
        });
        return res.send(bytes);
      }
      return res.status(502).json({ title: "Unsupported service response" });
    } catch {
      return res.status(503).json({ title: "Service unavailable" });
    }
  });
  app.use("/bff", (_req, res) => res.sendStatus(404));
  app.use(
    express.static(resolve(config.staticDir), {
      index: "index.html",
      maxAge: 0,
    }),
  );
  app.get("/", (_req, res) =>
    res.sendFile(resolve(config.staticDir, "index.html")),
  );
  app.use(
    (err: any, _req: Request, res: Response, _next: express.NextFunction) => {
      if (res.headersSent) return;
      const status =
        err?.type === "entity.too.large"
          ? 413
          : err instanceof SyntaxError
            ? 400
            : 500;
      res
        .status(status)
        .json({
          title:
            status === 413
              ? "Request too large"
              : status === 400
                ? "Invalid JSON"
                : "Portal service error",
          status,
        });
    },
  );
  return app;
}
