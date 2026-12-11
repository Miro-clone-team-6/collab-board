import type { Meta, StoryObj } from "@storybook/react-vite";
import { Typography, type TypographyVariant } from "./Typography";

const meta = {
  title: "UI/Typography",
  component: Typography,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Typography>;

export default meta;
type Story = StoryObj<typeof meta>;

const examples: Record<TypographyVariant, string> = {
  display: "Think together. Build together.",
  h1: "Настройки рабочего пространства · Workspace Settings",
  h2: "Недавние доски · Recent Boards",
  h3: "Публичный профиль · Public Profile",
  body: "Настройте уведомления и доступ к доскам для всей команды.",
  "body-medium": "Умная группировка уведомлений активна",
  caption: "Изменена 5 минут назад · Updated 5m ago",
  label: "Электронная почта",
  "section-label": "Пространства · Workspaces",
  mono: "BOARD-4821 · 482-910",
};

function Scale() {
  return (
    <div className="min-h-screen bg-background p-6 text-foreground">
      <div className="mx-auto grid max-w-3xl gap-5">
        {(Object.keys(examples) as TypographyVariant[]).map((variant) => (
          <div key={variant} className="grid gap-1 border-b pb-3">
            <Typography variant="section-label" className="text-muted-foreground">
              {variant}
            </Typography>
            <Typography
              variant={variant}
              className={variant === "caption" ? "text-muted-foreground" : undefined}
            >
              {examples[variant]}
            </Typography>
          </div>
        ))}
      </div>
    </div>
  );
}

export const Light: Story = { globals: { theme: "light" }, render: Scale };
export const Dark: Story = { globals: { theme: "dark" }, render: Scale };

export const SemanticsAndPolymorphism: Story = {
  globals: { theme: "light" },
  parameters: { throwPlayFunctionExceptions: true },
  render: () => (
    <div className="space-y-3 bg-background p-6 text-foreground">
      <Typography variant="h2">Default semantic h2</Typography>
      <Typography variant="h2" as="h3">
        H2 styled as h3
      </Typography>
      <Typography variant="h2" as="p" className="text-muted-foreground">
        H2 styled as muted paragraph
      </Typography>
      <Typography variant="mono">A1B2-C3D4</Typography>
      <div className="text-primary">
        <Typography variant="body">Inherited parent color</Typography>
      </div>
    </div>
  ),
  play: ({ canvas }) => {
    const defaultH2 = canvas.getByRole("heading", { name: "Default semantic h2", level: 2 });
    const polyH3 = canvas.getByRole("heading", { name: "H2 styled as h3", level: 3 });
    const mutedP = canvas.getByText("H2 styled as muted paragraph", { selector: "p" });
    const mono = canvas.getByText("A1B2-C3D4", { selector: "code" });
    const inherited = canvas.getByText("Inherited parent color", { selector: "p" });

    if (defaultH2.localName !== "h2" || polyH3.localName !== "h3" || mono.localName !== "code") {
      throw new Error("Typography should select the expected HTML tag");
    }

    const h2Style = getComputedStyle(defaultH2);
    const h3Style = getComputedStyle(polyH3);
    const pStyle = getComputedStyle(mutedP);
    const inheritedStyle = getComputedStyle(inherited);

    if (h2Style.fontSize !== h3Style.fontSize || h2Style.fontWeight !== h3Style.fontWeight) {
      throw new Error("Polymorphic as override should preserve variant typography");
    }

    if (pStyle.color === h2Style.color) {
      throw new Error("External text color class should override inherited foreground");
    }

    if (inheritedStyle.color === h2Style.color) {
      throw new Error("Typography should inherit text color from parent container");
    }
  },
};
