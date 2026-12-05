import { RegisterRequestSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class RegisterRequestDto extends createZodDto(RegisterRequestSchema) {}
