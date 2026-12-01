"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Dialog as D } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;

interface DialogContentProps extends React.ComponentPropsWithoutRef<typeof D.Content> {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  size?: "sm" | "md" | "lg";
}

/** Accessible modal with a subtle scale/fade transition (disabled under reduced motion). */
export function DialogContent({ open, title, description, size = "md", className, children, ...props }: DialogContentProps) {
  const reduce = useReducedMotion();
  const width = size === "sm" ? "max-w-md" : size === "lg" ? "max-w-2xl" : "max-w-lg";
  return (
    <AnimatePresence>
      {open && (
        <D.Portal forceMount>
          <D.Overlay asChild forceMount>
            <motion.div
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            />
          </D.Overlay>
          <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
            <D.Content asChild forceMount {...props}>
              <motion.div
                className={cn(
                  "relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[26px] border border-border-strong bg-surface/95 shadow-lg backdrop-blur-2xl sm:rounded-[26px]",
                  width,
                  className,
                )}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
              >
                <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
                  <div className="min-w-0">
                    <D.Title className="text-lg font-medium tracking-[-0.02em] text-foreground">{title}</D.Title>
                    {description ? (
                      <D.Description className="mt-1 text-sm text-muted">{description}</D.Description>
                    ) : (
                      <D.Description className="sr-only">{title}</D.Description>
                    )}
                  </div>
                  <D.Close className="-mr-1 rounded-full border border-border p-1.5 text-subtle transition-colors hover:bg-white/[0.06] hover:text-foreground" aria-label="Close">
                    <X className="size-4" />
                  </D.Close>
                </div>
                <div className="px-6 py-5">{children}</div>
              </motion.div>
            </D.Content>
          </div>
        </D.Portal>
      )}
    </AnimatePresence>
  );
}
