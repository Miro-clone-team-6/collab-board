import type { INestApplication } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { Server, type ServerOptions } from "socket.io";

export class OriginIoAdapter extends IoAdapter {
  constructor(
    app: INestApplication,
    private readonly allowedOrigins: readonly string[],
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions) {
    const serverOptions: Partial<ServerOptions> = {
      ...options,
      allowRequest: ({ headers }, callback) => {
        // Next.js передаёт публичный Origin, а Host может быть адресом API в сети Docker.
        const allowed =
          headers.origin === undefined
            ? headers["sec-fetch-site"] === undefined
            : this.allowedOrigins.includes(headers.origin);
        callback(null, allowed);
      },
    };
    return this.httpServer && port === 0
      ? new Server(this.httpServer, serverOptions)
      : new Server(port, serverOptions);
  }
}
