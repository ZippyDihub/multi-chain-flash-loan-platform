"use client";

import { Tabs as T } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/utils";

export const Tabs = T.Root;
export const TabsContent = T.Content;

export function TabsList({ className, ...props }: React.ComponentPropsWithoutRef<typeof T.List>) {
  return <T.List className={cn("inline-flex items-center gap-2", className)} {...props} />;
}

export function TabsTrigger({ className, ...props }: React.ComponentPropsWithoutRef<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={cn(
        "pill inline-flex h-9 items-center justify-center whitespace-nowrap px-4 text-[13px] font-medium text-subtle transition-colors hover:text-foreground data-[state=active]:border-white/35 data-[state=active]:bg-white/[0.06] data-[state=active]:text-foreground",
        className,
      )}
      {...props}
    />
  );
}
