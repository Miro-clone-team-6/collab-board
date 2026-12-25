import { CopyBoardRequestSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class CopyBoardRequestDto extends createZodDto(CopyBoardRequestSchema) {}
