import {
  Body,
  Controller,
  Get,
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
import {
  definitionInput,
  definitionList,
  historyList,
  instanceList,
  startInput,
  transitionInput,
  uuid,
  workList,
} from "./domain.js";
import { WorkflowEngine } from "./workflow.js";
import { schema } from "./schema.js";

@Controller("api/v1/workflow")
class WorkflowController {
  constructor(private readonly engine: WorkflowEngine) {}

  @Permission("workflow.define")
  @Post("definitions")
  define(@Principal() actor: Actor, @Body() data: unknown) {
    return this.engine.define(actor, parse(definitionInput, data));
  }

  @Permission("workflow.read")
  @Get("definitions")
  definitions(@Principal() actor: Actor, @Query() query: unknown) {
    return this.engine.definitions(actor, parse(definitionList, query));
  }

  @Permission("workflow.start")
  @Post("instances")
  start(@Principal() actor: Actor, @Body() data: unknown) {
    return this.engine.start(actor, parse(startInput, data));
  }

  @Permission("workflow.read")
  @Get("instances")
  instances(@Principal() actor: Actor, @Query() query: unknown) {
    return this.engine.instances(actor, parse(instanceList, query));
  }

  @Permission("workflow.read")
  @Get("instances/:id")
  instance(@Principal() actor: Actor, @Param("id") id: string) {
    return this.engine.instance(actor, parse(uuid, id));
  }

  @Permission("workflow.transition")
  @Post("instances/:id/transition")
  transition(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() data: unknown,
  ) {
    return this.engine.transition(
      actor,
      parse(uuid, id),
      "manual",
      parse(transitionInput, data),
    );
  }

  @Permission("workflow.approve")
  @Post("instances/:id/approve")
  approve(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() data: unknown,
  ) {
    return this.engine.transition(
      actor,
      parse(uuid, id),
      "approve",
      parse(transitionInput, data),
    );
  }

  @Permission("workflow.reject")
  @Post("instances/:id/reject")
  reject(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() data: unknown,
  ) {
    return this.engine.transition(
      actor,
      parse(uuid, id),
      "reject",
      parse(transitionInput, data),
    );
  }

  @Permission("workflow.read")
  @Get("instances/:id/history")
  history(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Query() query: unknown,
  ) {
    return this.engine.history(
      actor,
      parse(uuid, id),
      parse(historyList, query),
    );
  }

  @Permission("workflow.read")
  @Get("work")
  work(@Principal() actor: Actor, @Query() query: unknown) {
    return this.engine.work(actor, parse(workList, query));
  }
}

@Module({ controllers: [WorkflowController], providers: [WorkflowEngine] })
export class WorkflowModule {}

export const service = { name: "workflow", module: WorkflowModule, schema };
