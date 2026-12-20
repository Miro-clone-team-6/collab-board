import { BoardCardSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class BoardCardDto extends createZodDto(BoardCardSchema) {}
