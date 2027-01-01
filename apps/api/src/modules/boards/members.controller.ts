import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  UseInterceptors,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { ZodSerializerDto, ZodSerializerInterceptor } from "nestjs-zod";
import type { User } from "../../generated/prisma/client.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { BoardMemberDto } from "./dto/board-member.dto.js";
import { BoardMemberListResponseDto } from "./dto/board-member-list-response.dto.js";
import { BoardMemberParamsDto } from "./dto/board-member-params.dto.js";
import { BoardParamsDto } from "./dto/board-params.dto.js";
import { UpdateBoardMemberRequestDto } from "./dto/update-board-member-request.dto.js";
import { MembersService } from "./members.service.js";

const uuid = { type: "string", format: "uuid" } as const;
const boardId = { name: "id", description: "Board ID", schema: uuid };
const memberId = { name: "userId", description: "Member user ID", schema: uuid };
const notOwner = {
  description: "BOARD_FORBIDDEN — not the owner, target is the owner, or untrusted origin",
};
const notFound = { description: "BOARD_NOT_FOUND or MEMBER_NOT_FOUND" };
const busy = { description: "BOARD_BUSY — board operation timed out, retry later" };

@ApiTags("Board members")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: "Missing, expired or invalid access token" })
@Controller("boards/:id/members")
@UseInterceptors(ZodSerializerInterceptor)
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  @ApiOperation({ summary: "List the owner and members of a board, without emails" })
  @ApiParam(boardId)
  @ApiOkResponse({ description: "Owner first, then by join time", type: [BoardMemberDto] })
  @ApiBadRequestResponse({ description: "Invalid board UUID" })
  @ApiNotFoundResponse({
    description: "BOARD_NOT_FOUND — board is missing, deleted or inaccessible",
  })
  @ZodSerializerDto(BoardMemberListResponseDto)
  list(@CurrentUser() user: User, @Param() params: BoardParamsDto): Promise<BoardMemberDto[]> {
    return this.members.list(user.id, params.id);
  }

  @Patch(":userId")
  @ApiOperation({ summary: "Change a member role as the board owner" })
  @ApiParam(boardId)
  @ApiParam(memberId)
  @ApiOkResponse({ description: "Updated member", type: BoardMemberDto })
  @ApiBadRequestResponse({ description: "Invalid UUID or request body" })
  @ApiForbiddenResponse(notOwner)
  @ApiNotFoundResponse(notFound)
  @ApiConflictResponse({
    description: "MEMBER_CONFLICT — role changed since `version` was read, reload the members",
  })
  @ApiServiceUnavailableResponse(busy)
  @ZodSerializerDto(BoardMemberDto)
  update(
    @CurrentUser() user: User,
    @Param() params: BoardMemberParamsDto,
    @Body() body: UpdateBoardMemberRequestDto,
  ): Promise<BoardMemberDto> {
    return this.members.update(user.id, params.id, params.userId, body);
  }

  @Delete(":userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Remove a member as the board owner" })
  @ApiParam(boardId)
  @ApiParam(memberId)
  @ApiNoContentResponse({ description: "Member removed and disconnected" })
  @ApiBadRequestResponse({ description: "Invalid UUID" })
  @ApiForbiddenResponse(notOwner)
  @ApiNotFoundResponse(notFound)
  @ApiServiceUnavailableResponse(busy)
  remove(@CurrentUser() user: User, @Param() params: BoardMemberParamsDto): Promise<void> {
    return this.members.remove(user.id, params.id, params.userId);
  }
}
