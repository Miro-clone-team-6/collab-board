import { Module } from "@nestjs/common";
import { BoardSyncGateway } from "./board-sync.gateway.js";

@Module({ providers: [BoardSyncGateway] })
export class BoardsModule {}
