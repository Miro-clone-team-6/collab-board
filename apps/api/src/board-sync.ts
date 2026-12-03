import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { BoardSyncGateway } from "./modules/boards/board-sync.gateway.js";

// Синхронизация доски запускается отдельно от HTTP-модулей и Prisma.
@Module({ providers: [BoardSyncGateway] })
class BoardSyncModule {}

const app = await NestFactory.create(BoardSyncModule);
app.useWebSocketAdapter(new IoAdapter(app));
app.enableShutdownHooks();
await app.listen(3001, "127.0.0.1");
console.log("Синхронизация доски доступна через Socket.IO на http://127.0.0.1:3001/board-sync");
