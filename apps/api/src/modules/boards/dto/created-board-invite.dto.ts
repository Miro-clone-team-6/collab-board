import { CreatedBoardInviteSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class CreatedBoardInviteDto extends createZodDto(CreatedBoardInviteSchema) {}
