import { UpdateBoardMemberRequestSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateBoardMemberRequestDto extends createZodDto(UpdateBoardMemberRequestSchema) {}
