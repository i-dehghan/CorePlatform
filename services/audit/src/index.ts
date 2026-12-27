import {
  Body,
  Controller,
  Get,
  HttpCode,
  Module,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import {
  Permission,
  Principal,
  parse,
  type Actor,
} from "../../../packages/runtime/src/index.js";
import { AuditService } from "./service.js";
import {
  eventInput,
  listQuery,
  migration,
  statsQuery,
  uuid,
} from "./schema.js";

@Controller("api/v1/audit")
class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Post("events")
  @Permission("audit.ingest")
  @HttpCode(200)
  ingest(@Principal() actor: Actor, @Body() body: unknown) {
    return this.audit.ingest(actor, parse(eventInput, body));
  }
  @Get("events")
  @Permission("audit.read")
  list(@Principal() actor: Actor, @Query() query: unknown) {
    return this.audit.list(actor, parse(listQuery, query));
  }
  @Get("events/:id")
  @Permission("audit.read")
  get(@Principal() actor: Actor, @Param("id") id: unknown) {
    return this.audit.get(actor, parse(uuid, id));
  }
  @Get("traces/:correlationId")
  @Permission("audit.read")
  trace(
    @Principal() actor: Actor,
    @Param("correlationId") id: unknown,
    @Query() query: unknown,
  ) {
    return this.audit.list(actor, {
      ...parse(listQuery.omit({ correlationId: true }), query),
      correlationId: parse(uuid, id),
    });
  }
  @Get("requests/:requestId")
  @Permission("audit.read")
  requestTrace(
    @Principal() actor: Actor,
    @Param("requestId") id: unknown,
    @Query() query: unknown,
  ) {
    return this.audit.list(actor, {
      ...parse(listQuery.omit({ requestId: true }), query),
      requestId: parse(uuid, id),
    });
  }
  @Get("stats")
  @Permission("audit.read")
  stats(@Principal() actor: Actor, @Query() query: unknown) {
    return this.audit.stats(actor, parse(statsQuery, query));
  }
}
@Module({ controllers: [AuditController], providers: [AuditService] })
export class AuditModule {}
export const service = {
  name: "audit",
  module: AuditModule,
  schema: migration,
};
