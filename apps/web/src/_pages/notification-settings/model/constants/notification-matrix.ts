export const MATRIX_CHANNELS = [
  { id: "email", label: "Email" },
  { id: "telegram", label: "Telegram" },
  { id: "in-app", label: "In-App" },
] as const;

export const DEFAULT_CHANNEL_PREFERENCES = { email: true, telegram: true, "in-app": true };

export const NOTIFICATION_EVENTS = [
  {
    id: "board-invitation",
    label: "Board invitation",
    description: "When you are invited to join an active workspace canvas",
    color: "bg-primary",
    defaults: DEFAULT_CHANNEL_PREFERENCES,
  },
  {
    id: "comment-mention",
    label: "Mentioned in comment",
    description: "Whenever a teammate uses @mention on canvas stickies",
    color: "bg-generation",
    defaults: DEFAULT_CHANNEL_PREFERENCES,
  },
  {
    id: "comment-reply",
    label: "Reply to your comment",
    description: "Direct replies in active discussion threads",
    color: "bg-sticky-orange",
    defaults: DEFAULT_CHANNEL_PREFERENCES,
  },
  {
    id: "comment-resolved",
    label: "Comment resolved",
    description: "When feedback you were tracking has been finalized",
    color: "bg-success",
    defaults: { ...DEFAULT_CHANNEL_PREFERENCES, email: false },
  },
  {
    id: "board-access-changed",
    label: "Board access changed",
    description: "Changes in role rights, editing permissions, or privacy",
    color: "bg-destructive",
    defaults: DEFAULT_CHANNEL_PREFERENCES,
  },
  {
    id: "board-shared",
    label: "Board shared with you",
    description: "Shared link invitations and guest collaborator passes",
    color: "bg-generation",
    defaults: DEFAULT_CHANNEL_PREFERENCES,
  },
] as const;
