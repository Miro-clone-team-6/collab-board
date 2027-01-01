export {
  BOARD_BUSY,
  BOARD_FORBIDDEN,
  BOARD_NOT_FOUND,
  EMAIL_ALREADY_TAKEN,
  type ErrorCode,
  ErrorCodeSchema,
  INVALID_CREDENTIALS,
  INVALID_REFRESH_SESSION,
  INVITE_NOT_FOUND,
  MEMBER_CONFLICT,
  MEMBER_NOT_FOUND,
} from "./auth/error-code";
export {
  type HttpErrorBody,
  HttpErrorBodySchema,
  type HttpErrorIssue,
  HttpErrorIssueSchema,
} from "./auth/http-error";
export { type LoginRequest, LoginRequestSchema } from "./auth/login";
export { type RegisterRequest, RegisterRequestSchema } from "./auth/register";
export { type SessionResponse, SessionResponseSchema } from "./auth/session";
export { type UserResponse, UserResponseSchema } from "./auth/user";
export {
  type BoardId,
  BoardIdSchema,
  type BoardJoin,
  type BoardJoinAck,
  BoardJoinAckSchema,
  BoardJoinSchema,
  type BoardLeave,
  type BoardLeaveAck,
  BoardLeaveAckSchema,
  BoardLeaveSchema,
  type BoardPatchAck,
  BoardPatchAckSchema,
  type BoardPatchConflict,
  BoardPatchConflictSchema,
  type BoardPatchRejection,
  BoardPatchRejectionSchema,
  type BoardSyncAuth,
  BoardSyncAuthSchema,
  type BoardSyncClientEvents,
  type BoardSyncConnectError,
  BoardSyncConnectErrorSchema,
  type BoardSyncServerEvents,
} from "./board-sync/protocol";
export {
  BOARD_SYNC_MAX_ELEMENTS,
  BOARD_SYNC_MAX_FILE_LENGTH,
  BOARD_SYNC_MAX_FILES,
  BOARD_SYNC_MAX_MESSAGE_BYTES,
  type BoardChange,
  BoardChangeSchema,
  type BoardElement,
  BoardElementSchema,
  type BoardFile,
  BoardFileSchema,
  type BoardFiles,
  BoardFilesSchema,
  type BoardPatch,
  BoardPatchBroadcastSchema,
  BoardPatchSchema,
  type BoardRevision,
  BoardRevisionSchema,
  type BoardSnapshot,
  BoardSnapshotSchema,
  type BoardVersionedElement,
  BoardVersionedElementSchema,
} from "./board-sync/scene";
export {
  type BoardAccessRole,
  BoardAccessRoleSchema,
  type BoardCard,
  BoardCardSchema,
  type BoardListResponse,
  BoardListResponseSchema,
} from "./boards/board-card";
export { type BoardParams, BoardParamsSchema } from "./boards/board-params";
export { BoardTitleSchema } from "./boards/board-title";
export { type CreateBoardRequest, CreateBoardRequestSchema } from "./boards/create-board";
export {
  type AcceptBoardInviteRequest,
  AcceptBoardInviteRequestSchema,
  type BoardInvite,
  type BoardInviteListResponse,
  BoardInviteListResponseSchema,
  type BoardInviteParams,
  BoardInviteParamsSchema,
  type BoardInviteRole,
  BoardInviteRoleSchema,
  BoardInviteSchema,
  type BoardInviteStatus,
  BoardInviteStatusSchema,
  type CreateBoardInviteRequest,
  CreateBoardInviteRequestSchema,
  type CreatedBoardInvite,
  CreatedBoardInviteSchema,
} from "./boards/invite";
export {
  type BoardMember,
  type BoardMemberListResponse,
  BoardMemberListResponseSchema,
  type BoardMemberParams,
  BoardMemberParamsSchema,
  BoardMemberSchema,
  type UpdateBoardMemberRequest,
  UpdateBoardMemberRequestSchema,
} from "./boards/member";
export { type RenameBoardRequest, RenameBoardRequestSchema } from "./boards/rename-board";
export { type HealthResponse, HealthResponseSchema } from "./health/health-response";
