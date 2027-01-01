import { BoardInviteSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardInviteDto extends createZodDto(BoardInviteSchema) {}
