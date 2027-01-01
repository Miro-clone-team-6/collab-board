import { CreateBoardInviteRequestSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateBoardInviteRequestDto extends createZodDto(CreateBoardInviteRequestSchema) {}
