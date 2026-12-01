"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { ErrorState, InlineSpinner, UnavailableState } from "@/components/shared/states";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { passwordSchema } from "@/lib/validation/schemas";
import { AuthHeader } from "./auth-header";
import { PasswordField } from "./form-field";
import { SupabaseMissing } from "./supabase-missing";

const schema = z.object({ password: passwordSchema, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });

/** Sets a new password for the session established by the recovery link. */
export function ResetPasswordForm() {
  const supabase = getSupabaseBrowserClient();
  const router = useRouter();
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } });

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data }) => setHasSession(Boolean(data.user)));
  }, [supabase]);

  if (!supabase) return <SupabaseMissing />;
  if (hasSession === null) return <InlineSpinner label="Checking your reset link…" />;
  if (!hasSession) {
    return (
      <UnavailableState
        title="Reset link invalid or expired"
        message="Request a new password reset email and open the newest link."
        action={
          <Button size="sm" asChild>
            <Link href="/forgot-password">Request new link</Link>
          </Button>
        }
      />
    );
  }

  const onSubmit = form.handleSubmit(async ({ password }) => {
    setError(null);
    const { error: e } = await supabase.auth.updateUser({ password });
    if (e) return setError(e.message);
    toast.success("Password updated");
    router.replace("/dashboard");
    router.refresh();
  });

  return (
    <>
      <AuthHeader title="Choose a new password" description="Use a password you do not use anywhere else." />
      {error && <ErrorState className="mb-5" message={error} />}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <PasswordField label="New password" autoComplete="new-password" hint="At least 10 characters, including a letter and a number." {...form.register("password")} error={form.formState.errors.password?.message} />
        <PasswordField label="Confirm password" autoComplete="new-password" {...form.register("confirm")} error={form.formState.errors.confirm?.message} />
        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </>
  );
}
