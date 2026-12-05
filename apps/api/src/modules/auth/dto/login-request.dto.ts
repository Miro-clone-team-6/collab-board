import { LoginRequestSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class LoginRequestDto extends createZodDto(LoginRequestSchema) {}
