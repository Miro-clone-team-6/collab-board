import type { Meta, StoryObj } from "@storybook/react-vite";
import { Typography, type TypographyProps, type TypographyVariant } from "./Typography";

const meta = {
  title: "UI/Typography",
  component: Typography,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Typography>;

export default meta;
type Story = StoryObj<typeof meta>;

const examples: Record<TypographyVariant, [NonNullable<TypographyProps["as"]>, string]> = {
  "page-large": ["h1", "Settings · Настройки"],
  page: ["h2", "Design Team · Доски"],
  section: ["h3", "Notification Matrix · Недавние доски"],
  "section-strong": ["h3", "Public Profile · Публичный профиль"],
  panel: ["h4", "Comments · Комментарии"],
  toolbar: ["span", "Board Workspace · Доска"],
  card: ["h4", "Q4 Strategic Roadmap · Дорожная карта"],
  label: ["span", "Smart Digest Mode · Сводка"],
  body: ["p", "Choose how to receive updates. Настройте получение уведомлений."],
  caption: ["p", "Updated yesterday · Изменена вчера"],
};

function Scale() {
  return (
    <div className="min-h-screen bg-background p-6 text-foreground">
      <div className="mx-auto grid max-w-3xl gap-5">
        {(Object.keys(examples) as TypographyVariant[]).map((variant) => {
          const [as, example] = examples[variant];
          return (
            <div key={variant} className="grid gap-1 border-b pb-3">
              <Typography as="span" variant="caption" className="text-muted-foreground">
                {variant}
              </Typography>
              <Typography
                as={as}
                variant={variant}
                className={variant === "caption" ? "text-muted-foreground" : undefined}
              >
                {example}
              </Typography>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const Light: Story = { globals: { theme: "light" }, render: Scale };
export const Dark: Story = { globals: { theme: "dark" }, render: Scale };

export const SemanticsAndStyles: Story = {
  globals: { theme: "light" },
  parameters: { throwPlayFunctionExceptions: true },
  render: () => (
    <div className="space-y-2 bg-background p-6 text-foreground">
      <Typography as="h3" variant="page">
        Page title as a heading
      </Typography>
      <Typography as="p" variant="page" className="text-muted-foreground">
        Page title as a paragraph
      </Typography>
    </div>
  ),
  play: ({ canvas }) => {
    const heading = canvas.getByRole("heading", { name: "Page title as a heading", level: 3 });
    const paragraph = canvas.getByText("Page title as a paragraph", { selector: "p" });
    if (heading.localName !== "h3") {
      throw new Error("The heading should render as an h3 element");
    }

    const headingStyle = getComputedStyle(heading);
    const paragraphStyle = getComputedStyle(paragraph);

    for (const style of [headingStyle, paragraphStyle]) {
      if (
        style.fontSize !== "24px" ||
        style.fontWeight !== "700" ||
        style.lineHeight !== "30px" ||
        style.letterSpacing !== "-0.6px"
      ) {
        throw new Error("The page variant should retain its typography on either tag");
      }
    }

    if (paragraphStyle.color === headingStyle.color) {
      throw new Error("The muted foreground class should change the paragraph color");
    }
  },
};
