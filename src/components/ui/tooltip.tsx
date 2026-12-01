"use client";

import { Tooltip as T } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/utils";

export const TooltipProvider = T.Provider;

export function Tooltip({
  content,
  children,
  side = "top",
  className,
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  className?: string;
}) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          className={cn("z-50 max-w-xs rounded-xl border border-border-strong bg-surface px-3 py-2 text-xs leading-relaxed text-foreground shadow-lg", className)}
        >
          {content}
          <T.Arrow className="fill-[var(--ff-surface)]" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
