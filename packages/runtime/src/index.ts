import "reflect-metadata";
import {
  BadRequestException,
  Module,
  Global,
  Controller,
  Get,
  Catch,
  HttpException,
  ServiceUnavailableException,
  type ExceptionFilter,
  type ArgumentsHost,
  type Type,
} from "@nestjs/common";
import { APP_GUARD, NestFactory } from "@nestjs/core";
import express from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import type { Response, Request } from "express";
import type { ZodType } from "zod";
import { Database } from "./database.js";
import { guard, Public, type IdentityOptions } from "./auth.js";
export { Database } from "./database.js";
export { Permission, Principal, Public } from "./auth.js";
export type { Actor, Sql } from "./contracts.js";
export function parse<T>(schema: ZodType<T>, body: unknown): T {
  const p = schema.safeParse(body);
  if (!p.success)
    throw new BadRequestException({
      message: "Invalid request",
      issues: p.error.issues.map((x) => ({
        path: x.path.join("."),
        code: x.code,
      })),
    });
  return p.data;
}
export interface ServiceDefinition {
  name: string;
  module: Type<any>;
  schema: string;
  nonproductionOnly?: true;
}
export class RuntimeIdentity {
 readonly issuer:string;
 readonly resources:Readonly<Record<string,string>>;
 constructor(issuer:string,resources:Record<string,string>){
  this.issuer=new URL(issuer).href.replace(/\/$/,"");
  this.resources=Object.freeze({...resources});
 }
}
export type ServiceOptions = IdentityOptions & {
  databaseUrl?: string;
  dataDir?: string;
};
@Catch()
class SafeErrors implements ExceptionFilter {
  catch(err: unknown, host: ArgumentsHost) {
    const r = host.switchToHttp().getResponse<Response>();
    if (r.headersSent) return;
    const status =
      err instanceof HttpException
        ? err.getStatus()
        : ["23505", "23503", "23514"].includes((err as any)?.code)
          ? 409
          : 500;
    const detail =
      err instanceof HttpException
        ? err.message
        : status === 409
          ? "Conflict or invalid reference"
          : "Internal service error";
    r.status(status)
      .type("application/problem+json")
      .json({
        type: "about:blank",
        title: detail,
        status,
        instance: host.switchToHttp().getRequest<Request>().path,
        requestId: r.getHeader("X-Request-Id"),
      });
  }
}
export async function createService(
  def: ServiceDefinition,
  options: ServiceOptions,
) {
  if(def.nonproductionOnly&&(options.production||process.env.NODE_ENV==="production"))
    throw new Error("Nonproduction service is not approved for production");
  if (options.production && !options.databaseUrl)
    throw new Error("Production requires dedicated PostgreSQL database");
  const Guard = guard(options);
  const db = new Database({ ...options, name: def.name });
  try {
    await db.migrate(def.name, def.schema);
  } catch (e) {
    await db.onModuleDestroy();
    throw e;
  }
  @Global()
  @Module({
    providers: [{ provide: Database, useValue: db },
      {provide: RuntimeIdentity,useValue:Object.freeze(new RuntimeIdentity(options.issuer,options.resources))}],
    exports: [Database,RuntimeIdentity],
  })
  class Persistence {}
  @Controller()
  class Health {
    @Public() @Get("health/live") live() {
      return { status: "ok", service: def.name };
    }
    @Public() @Get("health/ready") async ready() {
      try {
        await db.query("SELECT 1");
        return { status: "ready", service: def.name };
      } catch {
        throw new ServiceUnavailableException("Database unavailable");
      }
    }
  }
  @Module({
    imports: [Persistence, def.module],
    controllers: [Health],
    providers: [{ provide: APP_GUARD, useClass: Guard }],
  })
  class RootModule {}
  const app = await NestFactory.create(RootModule, {
    bodyParser: false,
    logger: ["error", "warn"],
    abortOnError: false,
  });
  const server = app.getHttpAdapter().getInstance() as express.Express;
  server.disable("x-powered-by");
  server.use(helmet({ hsts: options.production ? undefined : false }));
  server.use((req: Request, res: Response, next: express.NextFunction) => {
    const incoming = req.get("x-request-id");
    const id =
      incoming && /^[a-zA-Z0-9._-]{1,80}$/.test(incoming)
        ? incoming
        : randomUUID();
    res.setHeader("X-Request-Id", id);
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  server.use(express.json({ limit: "512kb" }));
  server.use(
    (err: any, _req: Request, res: Response, next: express.NextFunction) => {
      if (err?.type === "entity.too.large" || err instanceof SyntaxError) {
        const status = err.type === "entity.too.large" ? 413 : 400;
        res
          .status(status)
          .type("application/problem+json")
          .json({
            type: "about:blank",
            title: status === 413 ? "Request too large" : "Invalid JSON",
            status,
            requestId: res.getHeader("X-Request-Id"),
          });
      } else next(err);
    },
  );
  app.useGlobalFilters(new SafeErrors());
  await app.init();
  return app;
}
