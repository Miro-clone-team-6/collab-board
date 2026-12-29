import { BoardMemberParamsSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardMemberParamsDto extends createZodDto(BoardMemberParamsSchema) {}
