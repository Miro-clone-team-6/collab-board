import { UserResponseSchema } from "@packages/contracts";
import { createZodDto } from "nestjs-zod";

export class UserResponseDto extends createZodDto(UserResponseSchema) {}
