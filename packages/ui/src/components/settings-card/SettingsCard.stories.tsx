import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Badge } from "../badge/Badge";
import { Button } from "../button/Button";
import { Field } from "../field/Field";
import { Input } from "../input/Input";
import { SettingsCard, SettingsCardFooter, SettingsCardHeader } from "./SettingsCard";

const meta = {
  title: "UI/SettingsCard",
  component: SettingsCard,
  parameters: { layout: "padded" },
} satisfies Meta<typeof SettingsCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function ProfileCard() {
    const [name, setName] = useState("John Doe");

    return (
      <SettingsCard className="max-w-xl">
        <SettingsCardHeader
          title="Public profile"
          description="How your name appears on cursors and sticky notes."
        >
          <Badge variant="secondary">Live</Badge>
        </SettingsCardHeader>
        <Field label="Full name" htmlFor="story-full-name" action="Required">
          <Input
            id="story-full-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-10"
          />
        </Field>
        <SettingsCardFooter>
          <Button>Save changes</Button>
          <Button variant="ghost" className="ml-auto" onClick={() => setName("John Doe")}>
            Reset
          </Button>
        </SettingsCardFooter>
      </SettingsCard>
    );
  },
};

export const Danger: Story = {
  render: () => (
    <SettingsCard tone="danger" className="max-w-xl">
      <SettingsCardHeader
        title={<span className="text-destructive">Delete your account</span>}
        description="This removes the account and access to its boards."
      />
      <SettingsCardFooter>
        <Button variant="destructive" className="ml-auto">
          Delete account
        </Button>
      </SettingsCardFooter>
    </SettingsCard>
  ),
};
