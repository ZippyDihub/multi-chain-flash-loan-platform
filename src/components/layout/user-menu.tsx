"use client";

import { ChevronDown, LogOut, Settings, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function UserMenu({ email, displayName, variant = "avatar" }: { email: string | null; displayName: string | null; variant?: "avatar" | "chip" }) {
  const router = useRouter();
  const initials = (displayName || email || "?").trim().slice(0, 1).toUpperCase();

  async function signOut() {
    const supabase = getSupabaseBrowserClient();
    const { error } = supabase ? await supabase.auth.signOut() : { error: null };
    if (error) {
      toast.error("Sign-out failed", { description: error.message });
      return;
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className={
            variant === "chip"
              ? "group flex min-w-0 items-center gap-2.5 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-white/[0.04]"
              : "flex size-10 items-center justify-center rounded-full"
          }
        >
          <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,#3a3550,#16151c)] text-[16px] font-medium tracking-[-0.02em] text-foreground ring-1 ring-white/15">
            {initials}
            <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-[var(--ff-background)] bg-success" aria-hidden />
          </span>
          {variant === "chip" && (
            <>
              <span className="hidden max-w-[180px] truncate text-[16px] font-medium tracking-[-0.02em] text-foreground md:block">{displayName || email || "Account"}</span>
              <ChevronDown className="hidden size-4 text-subtle transition-transform group-data-[state=open]:rotate-180 md:block" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={variant === "chip" ? "start" : "end"} className="w-64">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-medium text-foreground">{displayName || "Signed in"}</span>
          <span className="block truncate text-xs text-muted">{email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings">
            <User />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings#preferences">
            <Settings />
            Preferences
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem tone="danger" onSelect={() => void signOut()}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
