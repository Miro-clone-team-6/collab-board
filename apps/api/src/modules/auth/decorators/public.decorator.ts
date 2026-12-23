import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC_KEY = "isPublic";

// Без этой метки глобальный AccessTokenGuard требует access-токен на любом
// HTTP-маршруте: забытый декоратор закрывает эндпоинт, а не открывает.
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
