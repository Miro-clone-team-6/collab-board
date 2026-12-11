let accessToken: string | null = null;

/** Access-токен живёт только в памяти вкладки: после перезагрузки его нет. */
export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string): void {
  accessToken = token;
}

export function clearAccessToken(): void {
  accessToken = null;
}
