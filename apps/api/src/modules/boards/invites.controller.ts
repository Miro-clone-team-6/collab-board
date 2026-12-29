import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { ZodSerializerDto, ZodSerializerInterceptor } from "nestjs-zod";
import type { User } from "../../generated/prisma/client.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { AcceptBoardInviteRequestDto } from "./dto/accept-board-invite-request.dto.js";
import { BoardCardDto } from "./dto/board-card.dto.js";
import { BoardInviteDto } from "./dto/board-invite.dto.js";
import { BoardInviteListResponseDto } from "./dto/board-invite-list-response.dto.js";
import { BoardInviteParamsDto } from "./dto/board-invite-params.dto.js";
import { BoardParamsDto } from "./dto/board-params.dto.js";
import { CreateBoardInviteRequestDto } from "./dto/create-board-invite-request.dto.js";
import { CreatedBoardInviteDto } from "./dto/created-board-invite.dto.js";
import { InvitesService } from "./invites.service.js";

const boardId = {
  name: "id",
  description: "Board ID",
  schema: { type: "string", format: "uuid" },
} as const;
const notOwner = { description: "BOARD_FORBIDDEN — not the owner, or untrusted origin" };
const boardNotFound = {
  description: "BOARD_NOT_FOUND — board is missing, deleted or inaccessible",
};
const busy = { description: "BOARD_BUSY — board operation timed out, retry later" };

@ApiTags("Board invites")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: "Missing, expired or invalid access token" })
@Controller()
@UseInterceptors(ZodSerializerInterceptor)
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Post("boards/:id/invites")
  @ApiOperation({ summary: "Create an invite link as the board owner" })
  @ApiParam(boardId)
  @ApiCreatedResponse({
    description: "Invite with its secret token, which is returned only once",
    type: CreatedBoardInviteDto,
  })
  @ApiBadRequestResponse({ description: "Invalid board UUID or request body" })
  @ApiForbiddenResponse(notOwner)
  @ApiNotFoundResponse(boardNotFound)
  @ApiServiceUnavailableResponse(busy)
  @ZodSerializerDto(CreatedBoardInviteDto)
  create(
    @CurrentUser() user: User,
    @Param() params: BoardParamsDto,
    @Body() body: CreateBoardInviteRequestDto,
  ): Promise<CreatedBoardInviteDto> {
    return this.invites.create(user.id, params.id, body);
  }

  @Get("boards/:id/invites")
  @ApiOperation({ summary: "List invite links of a board as its owner" })
  @ApiParam(boardId)
  @ApiOkResponse({ description: "Invites, newest first, without tokens", type: [BoardInviteDto] })
  @ApiBadRequestResponse({ description: "Invalid board UUID" })
  @ApiForbiddenResponse(notOwner)
  @ApiNotFoundResponse(boardNotFound)
  @ZodSerializerDto(BoardInviteListResponseDto)
  list(@CurrentUser() user: User, @Param() params: BoardParamsDto): Promise<BoardInviteDto[]> {
    return this.invites.list(user.id, params.id);
  }

  @Delete("boards/:id/invites/:inviteId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Revoke an invite link; members who already joined keep access" })
  @ApiParam(boardId)
  @ApiParam({ name: "inviteId", schema: { type: "string", format: "uuid" } })
  @ApiNoContentResponse({ description: "Revoked now or earlier" })
  @ApiBadRequestResponse({ description: "Invalid UUID" })
  @ApiForbiddenResponse(notOwner)
  @ApiNotFoundResponse({ description: "BOARD_NOT_FOUND or INVITE_NOT_FOUND" })
  @ApiServiceUnavailableResponse(busy)
  revoke(@CurrentUser() user: User, @Param() params: BoardInviteParamsDto): Promise<void> {
    return this.invites.revoke(user.id, params.id, params.inviteId);
  }

  @Post("invites/accept")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: "Join a board by an invite token" })
  @ApiOkResponse({ description: "Board with the caller's actual role", type: BoardCardDto })
  @ApiBadRequestResponse({ description: "Invalid request body" })
  @ApiForbiddenResponse({ description: "Untrusted origin" })
  @ApiNotFoundResponse({
    description: "INVITE_NOT_FOUND — link is unknown, expired, revoked or its board is deleted",
  })
  @ApiTooManyRequestsResponse({ description: "Too many requests" })
  @ApiServiceUnavailableResponse(busy)
  @ZodSerializerDto(BoardCardDto)
  accept(
    @CurrentUser() user: User,
    @Body() body: AcceptBoardInviteRequestDto,
  ): Promise<BoardCardDto> {
    return this.invites.accept(user.id, body);
  }
}
