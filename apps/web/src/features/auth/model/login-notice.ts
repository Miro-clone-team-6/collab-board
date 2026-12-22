let pendingLoginNotice: string | null = null;

export function rememberLoginNotice(message: string): void {
  pendingLoginNotice = message;
}

export function peekLoginNotice(): string | null {
  return pendingLoginNotice;
}

export function consumeLoginNotice(): void {
  pendingLoginNotice = null;
}
