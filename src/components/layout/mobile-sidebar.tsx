"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Dialog } from "radix-ui";
import Link from "next/link";
import { Logo } from "./logo";
import { SidebarNav } from "./sidebar";

/** Accessible slide-over navigation for screens below the `lg` breakpoint. */
export function MobileSidebar({ open, onOpenChange, isAdmin }: { open: boolean; onOpenChange: (o: boolean) => void; isAdmin: boolean }) {
  const reduce = useReducedMotion();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount>
              <motion.div
                className="fixed inset-y-3 left-3 z-50 flex w-[min(86vw,300px)] flex-col rounded-[28px] border border-border-strong bg-surface/95 shadow-lg backdrop-blur-2xl lg:hidden"
                initial={reduce ? { opacity: 0 } : { x: "-100%" }}
                animate={reduce ? { opacity: 1 } : { x: 0 }}
                exit={reduce ? { opacity: 0 } : { x: "-100%" }}
                transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
              >
                <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                <Dialog.Description className="sr-only">FlashForge main navigation</Dialog.Description>
                <div className="flex h-20 items-center justify-between px-5">
                  <Link href="/dashboard" onClick={() => onOpenChange(false)}>
                    <Logo />
                  </Link>
                  <Dialog.Close className="rounded-full border border-border p-2 text-subtle hover:bg-white/[0.06] hover:text-foreground" aria-label="Close navigation">
                    <X className="size-5" />
                  </Dialog.Close>
                </div>
                <SidebarNav isAdmin={isAdmin} onNavigate={() => onOpenChange(false)} />
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
