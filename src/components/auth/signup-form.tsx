"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/shared/states";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/security/redirect";
import { emailSchema, passwordSchema } from "@/lib/validation/schemas";
import { AuthHeader } from "./auth-header";
import { FormField, PasswordField } from "./form-field";
import { SupabaseMissing } from "./supabase-missing";

const schema = z
  .object({ email: emailSchema, password: passwordSchema, confirm: z.string(), accept: z.literal(true, { error: "Please acknowledge the risk disclosure" }) })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });

type Values = z.input<typeof schema>;

export function SignupForm() {
  const supabase = getSupabaseBrowserClient();
  const router = useRouter();
  const next = safeNextPath(useSearchParams().get("next"));
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "", confirm: "" } });

  if (!supabase) return <SupabaseMissing />;

  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    const { data, error: e } = await supabase.auth.signUp({
      email: v.email,
      password: v.password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (e) return setError(e.message);
    if (data.session) {
      // Email confirmation disabled in this Supabase project — signed in immediately.
      router.replace(next);
      router.refresh();
      return;
    }
    setSentTo(v.email);
  });

  if (sentTo) {
    return (
      <div className="text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <MailCheck className="size-6" />
        </div>
        <h1 className="mt-5 text-xl font-medium tracking-[-0.025em] text-foreground">Confirm your email</h1>
        <p className="mt-2 text-sm text-muted">
          We sent a confirmation link to <span className="font-medium text-foreground">{sentTo}</span>. Open it on this device to finish creating your account.
        </p>
        <Button variant="secondary" className="mt-6" asChild>
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  const errors = form.formState.errors;
  return (
    <>
      <AuthHeader title="Create your account" description="Save strategies, simulations and verified execution history." />
      {error && <ErrorState className="mb-5" title="Sign-up failed" message={error} />}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormField label="Email" type="email" autoComplete="email" {...form.register("email")} error={errors.email?.message} />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          hint="At least 10 characters, including a letter and a number."
          {...form.register("password")}
          error={errors.password?.message}
        />
        <PasswordField label="Confirm password" autoComplete="new-password" {...form.register("confirm")} error={errors.confirm?.message} />
        <label className="flex items-start gap-2.5 text-sm text-muted">
          <input type="checkbox" className="mt-0.5 size-4 rounded border-border accent-[var(--ff-primary)]" {...form.register("accept")} />
          <span>
            I understand flash-loan strategies can lose money (including gas on reverted transactions) and simulations are not guarantees.{" "}
            <Link href="/docs#risks" className="text-primary hover:underline">
              Read the risks
            </Link>
            .
          </span>
        </label>
        {errors.accept && (
          <p className="text-xs text-danger" role="alert">
            {errors.accept.message}
          </p>
        )}
        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Create account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
