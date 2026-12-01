"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/shared/states";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { emailSchema } from "@/lib/validation/schemas";
import { AuthHeader } from "./auth-header";
import { FormField } from "./form-field";
import { SupabaseMissing } from "./supabase-missing";

const schema = z.object({ email: emailSchema });

export function ForgotPasswordForm() {
  const supabase = getSupabaseBrowserClient();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { email: "" } });
  if (!supabase) return <SupabaseMissing />;

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setError(null);
    const { error: e } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    if (e) return setError(e.message);
    setSent(true);
  });

  if (sent) {
    return (
      <div className="text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <MailCheck className="size-6" />
        </div>
        <h1 className="mt-5 text-xl font-medium tracking-[-0.025em] text-foreground">Check your email</h1>
        <p className="mt-2 text-sm text-muted">If an account exists for that address, a password reset link is on its way.</p>
        <Button variant="secondary" className="mt-6" asChild>
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <AuthHeader title="Reset your password" description="We will email you a secure link to choose a new password." />
      {error && <ErrorState className="mb-5" message={error} />}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormField label="Email" type="email" autoComplete="email" {...form.register("email")} error={form.formState.errors.email?.message} />
        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Send reset link
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
