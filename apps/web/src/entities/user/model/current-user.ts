import type { User } from "./types";

let currentUser: User | null = null;

export function getStoredUser(): User | null {
  return currentUser;
}

export function setStoredUser(user: User | null): void {
  currentUser = user;
}
