import { AcceptBoardInviteRequestSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class AcceptBoardInviteRequestDto extends createZodDto(AcceptBoardInviteRequestSchema) {}
