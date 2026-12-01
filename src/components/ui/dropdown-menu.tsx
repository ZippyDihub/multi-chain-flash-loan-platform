"use client";

import { DropdownMenu as M } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/utils";

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: React.ComponentPropsWithoutRef<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-[200px] overflow-hidden rounded-2xl border border-border-strong bg-surface/95 p-1.5 shadow-lg backdrop-blur-xl",
          "origin-[var(--radix-dropdown-menu-content-transform-origin)] data-[state=open]:animate-[ff-pop_140ms_ease-out]",
          className,
        )}
        {...props}
      />
    </M.Portal>
  );
}

export const DropdownMenuItem = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<typeof M.Item> & { tone?: "danger" }>(
  ({ className, tone, ...props }, ref) => (
    <M.Item
      ref={ref}
      className={cn(
        "flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-xl px-3 py-2 text-sm outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-white/[0.06] data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-subtle",
        tone === "danger" ? "text-danger [&_svg]:text-danger" : "text-foreground",
        className,
      )}
      {...props}
    />
  ),
);
DropdownMenuItem.displayName = "DropdownMenuItem";

export function DropdownMenuLabel({ className, ...props }: React.ComponentPropsWithoutRef<typeof M.Label>) {
  return <M.Label className={cn("px-2.5 py-1.5 text-xs font-medium text-subtle", className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }: React.ComponentPropsWithoutRef<typeof M.Separator>) {
  return <M.Separator className={cn("-mx-1.5 my-1.5 h-px bg-border", className)} {...props} />;
}
