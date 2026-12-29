import { BoardInviteParamsSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardInviteParamsDto extends createZodDto(BoardInviteParamsSchema) {}
