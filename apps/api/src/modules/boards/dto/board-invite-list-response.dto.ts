import { BoardInviteListResponseSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardInviteListResponseDto extends createZodDto(BoardInviteListResponseSchema) {}
