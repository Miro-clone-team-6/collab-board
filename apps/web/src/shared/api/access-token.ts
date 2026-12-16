import { createStore } from "zustand/vanilla";

type AccessTokenState = {
  accessToken: string | null;
};

const accessTokenStore = createStore<AccessTokenState>(() => ({
  accessToken: null,
}));

/** Access-токен живёт только в памяти вкладки: после перезагрузки его нет. */
export function getAccessToken(): string | null {
  return accessTokenStore.getState().accessToken;
}

export function setAccessToken(token: string): void {
  accessTokenStore.setState({ accessToken: token });
}

export function clearAccessToken(): void {
  accessTokenStore.setState({ accessToken: null });
}
