import { Module } from "@nestjs/common";
import { BoardSyncGateway } from "./board-sync.gateway.js";
import { BoardSyncService } from "./board-sync.service.js";

@Module({ providers: [BoardSyncGateway, BoardSyncService] })
export class BoardsModule {}
