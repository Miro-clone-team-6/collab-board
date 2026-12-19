import { CreateBoardRequestSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateBoardRequestDto extends createZodDto(CreateBoardRequestSchema) {}
