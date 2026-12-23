import { SessionResponseSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class SessionResponseDto extends createZodDto(SessionResponseSchema) {}
