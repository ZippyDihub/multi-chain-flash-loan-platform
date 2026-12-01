"use client";

import { Check, ChevronDown } from "lucide-react";
import { Select as S } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/utils";
import { inputClass } from "./input";

export const Select = S.Root;
export const SelectValue = S.Value;

export const SelectTrigger = React.forwardRef<HTMLButtonElement, React.ComponentPropsWithoutRef<typeof S.Trigger>>(
  ({ className, children, ...props }, ref) => (
    <S.Trigger ref={ref} className={cn(inputClass, "flex items-center justify-between gap-2 text-left data-[placeholder]:text-subtle", className)} {...props}>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <S.Icon asChild>
        <ChevronDown className="size-4 shrink-0 text-subtle" />
      </S.Icon>
    </S.Trigger>
  ),
);
SelectTrigger.displayName = "SelectTrigger";

export function SelectContent({ className, children, ...props }: React.ComponentPropsWithoutRef<typeof S.Content>) {
  return (
    <S.Portal>
      <S.Content
        position="popper"
        sideOffset={6}
        className={cn(
          "z-50 max-h-[min(var(--radix-select-content-available-height),360px)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-2xl border border-border-strong bg-surface/95 p-1.5 shadow-lg backdrop-blur-xl",
          "origin-[var(--radix-select-content-transform-origin)] data-[state=open]:animate-[ff-pop_140ms_ease-out]",
          className,
        )}
        {...props}
      >
        <S.Viewport>{children}</S.Viewport>
      </S.Content>
    </S.Portal>
  );
}

export const SelectItem = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<typeof S.Item>>(
  ({ className, children, ...props }, ref) => (
    <S.Item
      ref={ref}
      className={cn(
        "relative flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-xl py-2 pl-3 pr-8 text-sm text-foreground outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-white/[0.06] data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <S.ItemText>{children}</S.ItemText>
      <S.ItemIndicator className="absolute right-2.5 inline-flex">
        <Check className="size-4 text-primary-2" />
      </S.ItemIndicator>
    </S.Item>
  ),
);
SelectItem.displayName = "SelectItem";
