import { BoardParamsSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardParamsDto extends createZodDto(BoardParamsSchema) {}
