import "reflect-metadata";
import { RequestMethod } from "@nestjs/common";
import {
  MODULE_METADATA,
  PATH_METADATA,
  METHOD_METADATA,
} from "@nestjs/common/constants.js";
import { writeFileSync, mkdirSync } from "node:fs";
import { service as notification } from "../services/notification/src/index.js";
import { service as gateway } from "../services/gateway/src/index.js";
import { service as files } from "../services/files/src/index.js";
import { service as audit } from "../services/audit/src/index.js";
import { service as workflow } from "../services/workflow/src/index.js";
import { service as payment } from "../services/payment/src/index.js";
import { service as billing } from "../services/billing/src/index.js";
import { service as ticketing } from "../services/ticketing/src/index.js";
import { service as events } from "../services/events/src/index.js";
import { service as configuration } from "../services/configuration/src/index.js";
import { service as vault } from "../services/vault/src/index.js";
const definitions = [
  notification,
  gateway,
  files,
  audit,
  workflow,
  payment,
  billing,
  ticketing,
  events,
  configuration,
  vault,
];
const output = "docs/openapi";
mkdirSync(output, { recursive: true });
for (const def of definitions) {
  const paths: Record<string, any> = {
    "/health/live": {
      get: {
        security: [],
        summary: "Liveness",
        responses: { 200: { description: "Process alive" } },
      },
    },
    "/health/ready": {
      get: {
        security: [],
        summary: "Database readiness",
        responses: {
          200: { description: "Ready" },
          503: { description: "Unavailable" },
        },
      },
    },
  };
  const permissions = new Set<string>();
  const controllers =
    Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, def.module) ?? [];
  for (const c of controllers) {
    const prefix = Reflect.getMetadata(PATH_METADATA, c) ?? "";
    for (const key of Object.getOwnPropertyNames(c.prototype)) {
      const handler = c.prototype[key];
      if (typeof handler !== "function") continue;
      const method = Reflect.getMetadata(METHOD_METADATA, handler);
      if (method === undefined) continue;
      const permission =
        Reflect.getMetadata("wcp:permission", handler) ??
        Reflect.getMetadata("wcp:permission", c);
      if (!permission) throw new Error(`${def.name}:${key} missing permission`);
      permissions.add(permission);
      const route = Reflect.getMetadata(PATH_METADATA, handler) ?? "";
      const base = `/${prefix}/${route}`
        .replace(/\/+/g, "/")
        .replace(/\/$/, "");
      const path = base.replace(/:([a-zA-Z0-9_]+)/g, "{$1}");
      const pathParams = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => ({
        name: m[1],
        in: "path",
        required: true,
        schema: { type: "string" },
      }));
      const methods =
        method === RequestMethod.ALL
          ? ["get", "post", "put", "patch", "delete"]
          : [RequestMethod[method].toLowerCase()];
      for (const verb of methods) {
        const op: any = {
          operationId: `${def.name}_${key}_${verb}`,
          summary: key.replace(/([a-z])([A-Z])/g, "$1 $2"),
          security: [{ bearerAuth: [] }],
          "x-imbria-permission": permission,
          parameters: [
            ...pathParams,
            {
              name: "X-Imbria-Resource",
              in: "header",
              required: false,
              description:
                "Configured service audience; required when server serves multiple tenant resources.",
              schema: { type: "string" },
            },
            {
              name: "X-Request-Id",
              in: "header",
              required: false,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "Successful operation" },
            "201": { description: "Created" },
            "400": {
              description: "Validation failed",
              content: {
                "application/problem+json": {
                  schema: { $ref: "#/components/schemas/Problem" },
                },
              },
            },
            "401": { description: "Authentication failed" },
            "403": { description: "Permission or audience denied" },
            "404": { description: "Resource not found" },
            "409": { description: "Conflict" },
            "429": { description: "Rate limit" },
            "503": { description: "Identity or downstream unavailable" },
          },
        };
        if (["post", "patch", "put"].includes(verb))
          op.requestBody = {
            description:
              "See linked service API documentation and domain validation for exact fields.",
            content: { "application/json": { schema: { type: "object" } } },
          };
        if (paths[path]?.[verb])
          throw new Error("Duplicate route " + verb + " " + path);
        (paths[path] ??= {})[verb] = op;
      }
    }
  }
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "CorePlatform " + def.name,
      version: "0.1.0",
      description:
        "Route and permission inventory generated from actual NestJS controllers. Body/query details are documented in the service guide; this is not yet a full schema-generated client contract.",
    },
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description:
            "Imbria opaque OAuth access token scoped to this resource; never an ID/refresh token.",
        },
      },
      schemas: {
        Problem: {
          type: "object",
          properties: {
            type: { type: "string" },
            title: { type: "string" },
            status: { type: "integer" },
            requestId: { type: "string" },
          },
          required: ["type", "title", "status"],
        },
      },
    },
    "x-imbria-permissions": [...permissions].sort(),
  };
  writeFileSync(
    `${output}/${def.name}.json`,
    JSON.stringify(spec, null, 2) + "\n",
  );
}
