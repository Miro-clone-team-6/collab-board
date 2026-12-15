"use client";

import { Button, Typography } from "@packages/ui/components";
import { Check, Copy, ExternalLink, LoaderCircle, Send } from "lucide-react";
import { useState } from "react";
import { TELEGRAM_PREVIEW } from "../model/constants/delivery-channels";

export function TelegramConnectionPanel() {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(TELEGRAM_PREVIEW.verificationCode);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <div className="mt-4 rounded-xl bg-accent/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography as="h3" variant="body-medium" className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Send aria-hidden="true" className="size-3.5" />
          </span>
          Connect your Telegram
        </Typography>
        <span className="flex items-center gap-2 text-xs text-muted-foreground italic">
          <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin text-primary/40" />
          Waiting for connection...
        </span>
      </div>
      <ol className="mt-4 flex flex-col gap-3 text-sm text-muted-foreground [counter-reset:step]">
        <li className="flex items-start gap-3 [counter-increment:step] before:flex before:size-5 before:shrink-0 before:items-center before:justify-center before:rounded-full before:bg-primary/10 before:text-xs before:text-primary before:content-[counter(step)]">
          <span>
            Open our bot{" "}
            <a
              href={`https://t.me/${TELEGRAM_PREVIEW.botUsername.slice(1)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-ring"
            >
              {TELEGRAM_PREVIEW.botUsername}
              <ExternalLink aria-hidden="true" className="size-3" />
            </a>{" "}
            in Telegram
          </span>
        </li>
        <li className="flex items-start gap-3 [counter-increment:step] before:flex before:size-5 before:shrink-0 before:items-center before:justify-center before:rounded-full before:bg-primary/10 before:text-xs before:text-primary before:content-[counter(step)]">
          <span>
            Send the{" "}
            <code className="rounded bg-background px-2 py-0.5 text-foreground">/connect</code>{" "}
            command to start pairing
          </span>
        </li>
        <li className="flex flex-wrap items-center gap-3 [counter-increment:step] before:flex before:size-5 before:shrink-0 before:items-center before:justify-center before:rounded-full before:bg-primary/10 before:text-xs before:text-primary before:content-[counter(step)]">
          <span>Enter verification code:</span>
          <Button
            variant="outline"
            size="sm"
            onClick={copyCode}
            aria-label="Copy verification code"
          >
            <code className="tracking-wider text-primary">{TELEGRAM_PREVIEW.verificationCode}</code>
            {copyStatus === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          </Button>
        </li>
      </ol>
      <output className="mt-2 block text-xs text-muted-foreground">
        {copyStatus === "copied" ? "Code copied." : null}
        {copyStatus === "error" ? "Could not copy the code. Select and copy it manually." : null}
      </output>
    </div>
  );
}
