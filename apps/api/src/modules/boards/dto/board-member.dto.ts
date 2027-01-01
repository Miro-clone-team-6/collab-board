import { BoardMemberSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardMemberDto extends createZodDto(BoardMemberSchema) {}
