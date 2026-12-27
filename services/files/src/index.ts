import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  Param,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import {
  Permission,
  Principal,
  parse,
  type Actor,
} from "../../../packages/runtime/src/index.js";
import { FilesService } from "./files.service.js";
import {
  fileIdSchema,
  grantSchema,
  listSchema,
  redeemSchema,
  uploadSchema,
} from "./validation.js";
import { schema } from "./persistence.js";

function attachment(res: Response, file: { filename: string; bytes: Buffer }) {
  // A fixed ASCII fallback and RFC 5987 encoding avoid header injection;
  // never use the supplied name as a filesystem path.
  const encoded = encodeURIComponent(file.filename).replace(
    /['()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  res.set({
    "Content-Type": "application/octet-stream",
    "Content-Length": String(file.bytes.length),
    "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encoded}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox; default-src 'none'",
  });
  res.status(200).send(file.bytes);
}
@Controller("api/v1/files")
class FilesController {
  constructor(private readonly files: FilesService) {}
  @Post()
  @Permission("files.write")
  upload(@Principal() actor: Actor, @Body() input: unknown) {
    return this.files.upload(actor, parse(uploadSchema, input));
  }
  @Get()
  @Permission("files.read")
  list(@Principal() actor: Actor, @Query() query: unknown) {
    const { limit, offset } = parse(listSchema, query);
    return this.files.list(actor, limit, offset);
  }
  @Get("quota")
  @Permission("files.read")
  quota(@Principal() actor: Actor) {
    return this.files.quota(actor);
  }
  @Get(":id")
  @Permission("files.read")
  info(@Principal() actor: Actor, @Param("id") id: string) {
    return this.files.info(actor, parse(fileIdSchema, id));
  }
  @Get(":id/content")
  @Permission("files.read")
  async content(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Res() res: Response,
  ) {
    attachment(res, await this.files.content(actor, parse(fileIdSchema, id)));
  }
  @Delete(":id")
  @HttpCode(204)
  @Permission("files.write")
  async remove(@Principal() actor: Actor, @Param("id") id: string) {
    await this.files.remove(actor, parse(fileIdSchema, id));
  }
  @Post(":id/grants")
  @Permission("files.share")
  grant(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() input: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.set("Cache-Control", "private, no-store");
    return this.files.grant(
      actor,
      parse(fileIdSchema, id),
      parse(grantSchema, input).expiresIn,
    );
  }
  @Post(":id/grants/redeem")
  @Permission("files.redeem")
  async redeem(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() input: unknown,
    @Res() res: Response,
  ) {
    attachment(
      res,
      await this.files.redeem(
        actor,
        parse(fileIdSchema, id),
        parse(redeemSchema, input).token,
      ),
    );
  }
}

@Module({ controllers: [FilesController], providers: [FilesService] })
class FilesModule {}

export const service = { name: "files", module: FilesModule, schema };
