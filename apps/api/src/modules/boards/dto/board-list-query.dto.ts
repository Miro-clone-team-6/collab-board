import { BoardListQuerySchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardListQueryDto extends createZodDto(BoardListQuerySchema) {}
