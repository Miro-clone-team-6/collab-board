import { RenameBoardRequestSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class RenameBoardRequestDto extends createZodDto(RenameBoardRequestSchema) {}
