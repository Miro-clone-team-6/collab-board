import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { TagInput } from "./TagInput";

const meta = {
  title: "UI/TagInput",
  component: TagInput,
  parameters: { layout: "centered" },
} satisfies Meta<typeof TagInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CollaboratorEmails: Story = {
  render: () => {
    const [emails, setEmails] = useState(["anna@collab.io", "ivan@collab.io"]);
    const [error, setError] = useState<string | null>(null);

    return (
      <div className="flex w-[420px] flex-col gap-2">
        <TagInput
          value={emails}
          onValueChange={(next) => {
            setEmails(next);
            setError(null);
          }}
          validate={(tag) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tag)}
          onInvalidTag={(tag) => setError(`«${tag}» не похоже на email`)}
          invalid={error !== null}
          placeholder="Введите email и нажмите Enter…"
          aria-label="Список приглашаемых участников"
        />
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
      </div>
    );
  },
};
