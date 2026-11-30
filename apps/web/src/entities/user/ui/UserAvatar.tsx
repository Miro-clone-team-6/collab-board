import { Avatar, AvatarFallback } from "@packages/ui/components";
import type { User } from "../model/types";

export function UserAvatar({ user }: { user: User }) {
  return (
    <Avatar title={user.name} className="bg-primary after:border-transparent">
      <AvatarFallback className="bg-primary text-sm font-semibold text-primary-foreground">
        {user.name.charAt(0)}
      </AvatarFallback>
    </Avatar>
  );
}
