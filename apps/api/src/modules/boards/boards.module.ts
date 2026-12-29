import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { BoardAccessService } from "./board-access.service.js";
import { BoardAccessChanges } from "./board-access-changes.js";
import { BoardSyncGateway } from "./board-sync.gateway.js";
import { BoardSyncService } from "./board-sync.service.js";
import { BoardsController } from "./boards.controller.js";
import { BoardsRepository } from "./boards.repository.js";
import { BoardsService } from "./boards.service.js";
import { InvitesController } from "./invites.controller.js";
import { InvitesRepository } from "./invites.repository.js";
import { InvitesService } from "./invites.service.js";
import { MembersController } from "./members.controller.js";
import { MembersRepository } from "./members.repository.js";
import { MembersService } from "./members.service.js";

@Module({
  imports: [AuthModule],
  controllers: [BoardsController, InvitesController, MembersController],
  providers: [
    BoardAccessChanges,
    BoardSyncGateway,
    BoardSyncService,
    BoardAccessService,
    BoardsRepository,
    BoardsService,
    InvitesRepository,
    InvitesService,
    MembersRepository,
    MembersService,
  ],
})
export class BoardsModule {}
