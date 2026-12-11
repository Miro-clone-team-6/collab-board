import { getStoredUser } from "../model/current-user";
import type { User } from "../model/types";

export function getCurrentUser(): User {
  return getStoredUser() ?? { id: "", name: "", email: "" };
}
