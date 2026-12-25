import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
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
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { ZodSerializerDto, ZodSerializerInterceptor } from "nestjs-zod";
import type { User } from "../../generated/prisma/client.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { BoardsService } from "./boards.service.js";
import { BoardCardDto } from "./dto/board-card.dto.js";
import { BoardListQueryDto } from "./dto/board-list-query.dto.js";
import { BoardListResponseDto } from "./dto/board-list-response.dto.js";
import { BoardParamsDto } from "./dto/board-params.dto.js";
import { CopyBoardRequestDto } from "./dto/copy-board-request.dto.js";
import { CreateBoardRequestDto } from "./dto/create-board-request.dto.js";
import { RenameBoardRequestDto } from "./dto/rename-board-request.dto.js";

const boardId = {
  name: "id",
  description: "Board ID",
  schema: { type: "string", format: "uuid" },
} as const;
const notFound = { description: "BOARD_NOT_FOUND — board is missing, deleted or inaccessible" };

@ApiTags("Boards")
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: "Missing, expired or invalid access token" })
@Controller("boards")
@UseInterceptors(ZodSerializerInterceptor)
export class BoardsController {
  constructor(private readonly boards: BoardsService) {}

  @Get()
  @ApiOperation({ summary: "List accessible boards with cursor pagination, search and filters" })
  @ApiOkResponse({ description: "Page of owned and shared boards", type: BoardListResponseDto })
  @ApiBadRequestResponse({ description: "Invalid query or cursor" })
  @ZodSerializerDto(BoardListResponseDto)
  list(
    @CurrentUser() user: User,
    @Query() query: BoardListQueryDto,
  ): Promise<BoardListResponseDto> {
    return this.boards.list(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: "Create a board owned by the current user" })
  @ApiCreatedResponse({ description: "Created board", type: BoardCardDto })
  @ApiBadRequestResponse({ description: "Invalid request body" })
  @ApiForbiddenResponse({ description: "Untrusted origin" })
  @ZodSerializerDto(BoardCardDto)
  create(@CurrentUser() user: User, @Body() body: CreateBoardRequestDto): Promise<BoardCardDto> {
    return this.boards.create(user.id, body);
  }

  @Post(":id/copy")
  @ApiOperation({ summary: "Copy a visible board into a new board owned by the current user" })
  @ApiParam(boardId)
  @ApiCreatedResponse({ description: "Copied board", type: BoardCardDto })
  @ApiBadRequestResponse({ description: "Invalid board UUID or request body" })
  @ApiForbiddenResponse({ description: "Untrusted origin" })
  @ApiNotFoundResponse(notFound)
  @ZodSerializerDto(BoardCardDto)
  copy(
    @CurrentUser() user: User,
    @Param() params: BoardParamsDto,
    @Body() body: CopyBoardRequestDto,
  ): Promise<BoardCardDto> {
    return this.boards.copy(user.id, params.id, body);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get board metadata and the current user's role" })
  @ApiParam(boardId)
  @ApiOkResponse({ description: "Board metadata", type: BoardCardDto })
  @ApiBadRequestResponse({ description: "Invalid board UUID" })
  @ApiNotFoundResponse(notFound)
  @ZodSerializerDto(BoardCardDto)
  getById(@CurrentUser() user: User, @Param() params: BoardParamsDto): Promise<BoardCardDto> {
    return this.boards.getById(user.id, params.id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Rename a board as owner or editor" })
  @ApiParam(boardId)
  @ApiOkResponse({ description: "Renamed board", type: BoardCardDto })
  @ApiBadRequestResponse({ description: "Invalid board UUID or request body" })
  @ApiForbiddenResponse({
    description: "BOARD_FORBIDDEN — viewer cannot rename, or untrusted origin",
  })
  @ApiNotFoundResponse(notFound)
  @ApiServiceUnavailableResponse({ description: "Board operation timed out, retry later" })
  @ZodSerializerDto(BoardCardDto)
  rename(
    @CurrentUser() user: User,
    @Param() params: BoardParamsDto,
    @Body() body: RenameBoardRequestDto,
  ): Promise<BoardCardDto> {
    return this.boards.rename(user.id, params.id, body);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Move a board to trash as owner" })
  @ApiParam(boardId)
  @ApiNoContentResponse({ description: "Board moved to trash" })
  @ApiBadRequestResponse({ description: "Invalid board UUID" })
  @ApiForbiddenResponse({
    description: "BOARD_FORBIDDEN — only the owner can delete, or untrusted origin",
  })
  @ApiNotFoundResponse(notFound)
  @ApiServiceUnavailableResponse({ description: "Board operation timed out, retry later" })
  remove(@CurrentUser() user: User, @Param() params: BoardParamsDto): Promise<void> {
    return this.boards.remove(user.id, params.id);
  }
}
