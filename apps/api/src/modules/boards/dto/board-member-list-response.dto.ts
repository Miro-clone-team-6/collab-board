import { BoardMemberListResponseSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardMemberListResponseDto extends createZodDto(BoardMemberListResponseSchema) {}
