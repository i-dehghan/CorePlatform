import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  ServiceUnavailableException,
  UnauthorizedException,
  type CanActivate,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { Actor } from "./contracts.js";
export const Permission = (permission: string) =>
  SetMetadata("wcp:permission", permission);
export const Public = () => SetMetadata("wcp:public", true);
export const Principal = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest().actor as Actor,
);
export interface IdentityOptions {
  issuer: string;
  resources: Record<string, string>;
  production?: boolean;
}
export function validateIdentity(options: IdentityOptions) {
  const u = new URL(options.issuer);
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname.replace(/\/$/, "") !== "/oidc" ||
    (u.protocol !== "https:" &&
      (options.production ||
        !["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) ||
        u.protocol !== "http:"))
  )
    throw new Error(
      "IMBRIA_ISSUER must be a trusted HTTPS issuer ending in /oidc (loopback HTTP only in development)",
    );
  const entries = Object.entries(options.resources);
  if (
    !entries.length ||
    entries.some(
      ([r, o]) =>
        !/^[a-z0-9][a-z0-9-]{0,79}$/.test(r) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          o,
        ),
    )
  )
    throw new Error("Invalid configured resource map");
}
export function guard(options: IdentityOptions) {
  validateIdentity(options);
  const base = new URL("/api/v1/", options.issuer);
  const lookup = async (path: string, token: string, body?: object) => {
    try {
      return await fetch(new URL(path, base), {
        method: body ? "POST" : "GET",
        headers: {
          authorization: `Bearer ${token}`,
          ...(body ? { "content-type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(3500),
      });
    } catch {
      throw new ServiceUnavailableException("Central identity unavailable");
    }
  };
  @Injectable()
  class Guard implements CanActivate {
    constructor(private reflector: Reflector) {}
    async canActivate(ctx: ExecutionContext) {
      if (
        this.reflector.getAllAndOverride<boolean>("wcp:public", [
          ctx.getHandler(),
          ctx.getClass(),
        ])
      )
        return true;
      const permission = this.reflector.getAllAndOverride<string>(
        "wcp:permission",
        [ctx.getHandler(), ctx.getClass()],
      );
      if (!permission)
        throw new ForbiddenException("No route permission configured");
      const req = ctx.switchToHttp().getRequest<Request & { actor?: Actor }>();
      const token = req
        .get("authorization")
        ?.match(/^Bearer ([A-Za-z0-9._~-]{1,2048})$/i)?.[1];
      if (!token) throw new UnauthorizedException();
      const requested = req.get("x-imbria-resource");
      const resource =
        requested ??
        (Object.keys(options.resources).length === 1
          ? Object.keys(options.resources)[0]
          : undefined);
      if (!resource || !Object.hasOwn(options.resources, resource))
        throw new ForbiddenException("Unknown resource audience");
      const org = options.resources[resource];
      let response = await lookup("service/check", token, {
        resource,
        permission,
      });
      if (response.status === 401) {
        response = await lookup("profile", token);
        if (response.status === 401) throw new UnauthorizedException();
        if (response.status === 403) throw new ForbiddenException();
        if (!response.ok)
          throw new ServiceUnavailableException("Central identity unavailable");
        let p: any;
        try {
          p = await response.json();
        } catch {
          throw new ServiceUnavailableException("Invalid identity response");
        }
        if (
          p.application !== resource ||
          p.organizationId !== org ||
          p.issuer !== options.issuer.replace(/\/$/, "") ||
          typeof p.subject !== "string" ||
          !Number.isFinite(p.tokenExpiresAt) ||
          p.tokenExpiresAt <= Date.now() / 1000 ||
          !Array.isArray(p.permissions) ||
          !p.permissions.includes(permission)
        )
          throw new ForbiddenException("Permission or audience denied");
        req.actor = {
          kind: "user",
          organizationId: org,
          clientId: resource,
          subject: p.subject,
          resource,
        };
        return true;
      }
      if (response.status === 403) throw new ForbiddenException();
      if (response.status === 429)
        throw new ServiceUnavailableException("Identity quota exceeded");
      if (!response.ok)
        throw new ServiceUnavailableException("Central identity unavailable");
      let p: any;
      try {
        p = await response.json();
      } catch {
        throw new ServiceUnavailableException("Invalid identity response");
      }
      if (
        p.allowed !== true ||
        p.organizationId !== org ||
        p.audience !== `urn:imbria:api:${resource}` ||
        typeof p.clientId !== "string" ||
        !p.clientId
      )
        throw new ForbiddenException("Permission or audience denied");
      req.actor = {
        kind: "machine",
        organizationId: org,
        clientId: p.clientId,
        resource,
      };
      return true;
    }
  }
  return Guard;
}
