import { BoardListResponseSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardListResponseDto extends createZodDto(BoardListResponseSchema) {}
