"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorState } from "@/components/shared/states";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/security/redirect";
import { emailSchema } from "@/lib/validation/schemas";
import { AuthHeader } from "./auth-header";
import { FormField, PasswordField } from "./form-field";
import { SupabaseMissing } from "./supabase-missing";

const passwordLogin = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password") });
const magicLink = z.object({ email: emailSchema });

export function LoginForm() {
  const supabase = getSupabaseBrowserClient();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"));
  const [error, setError] = useState<string | null>(params.get("error"));
  const [sentTo, setSentTo] = useState<string | null>(null);

  const pw = useForm<z.infer<typeof passwordLogin>>({ resolver: zodResolver(passwordLogin), defaultValues: { email: "", password: "" } });
  const ml = useForm<z.infer<typeof magicLink>>({ resolver: zodResolver(magicLink), defaultValues: { email: "" } });

  if (!supabase) return <SupabaseMissing />;

  const onPassword = pw.handleSubmit(async (v) => {
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword(v);
    if (e) return setError(e.message);
    router.replace(next);
    router.refresh();
  });

  const onMagic = ml.handleSubmit(async (v) => {
    setError(null);
    const { error: e } = await supabase.auth.signInWithOtp({
      email: v.email,
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (e) return setError(e.message);
    setSentTo(v.email);
  });

  if (sentTo) {
    return (
      <div className="text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <MailCheck className="size-6" />
        </div>
        <h1 className="mt-5 text-xl font-medium tracking-[-0.025em] text-foreground">Check your inbox</h1>
        <p className="mt-2 text-sm text-muted">
          If an account exists for <span className="font-medium text-foreground">{sentTo}</span>, we sent a sign-in link.
        </p>
        <Button variant="secondary" className="mt-6" onClick={() => setSentTo(null)}>
          Use a different method
        </Button>
      </div>
    );
  }

  return (
    <>
      <AuthHeader title="Welcome back" description="Sign in to manage strategies and executions." />
      {error && <ErrorState className="mb-5" title="Sign-in failed" message={error} />}
      <Tabs defaultValue="password">
        <TabsList className="mb-5 grid w-full grid-cols-2">
          <TabsTrigger value="password">Password</TabsTrigger>
          <TabsTrigger value="magic">Email link</TabsTrigger>
        </TabsList>
        <TabsContent value="password">
          <form onSubmit={onPassword} className="space-y-4" noValidate>
            <FormField label="Email" type="email" autoComplete="email" {...pw.register("email")} error={pw.formState.errors.email?.message} />
            <PasswordField
              label="Password"
              autoComplete="current-password"
              {...pw.register("password")}
              error={pw.formState.errors.password?.message}
              trailing={
                <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">
                  Forgot password?
                </Link>
              }
            />
            <Button type="submit" className="w-full" loading={pw.formState.isSubmitting}>
              Sign in
            </Button>
          </form>
        </TabsContent>
        <TabsContent value="magic">
          <form onSubmit={onMagic} className="space-y-4" noValidate>
            <FormField label="Email" type="email" autoComplete="email" {...ml.register("email")} error={ml.formState.errors.email?.message} />
            <Button type="submit" className="w-full" loading={ml.formState.isSubmitting}>
              Email me a sign-in link
            </Button>
          </form>
        </TabsContent>
      </Tabs>
      <p className="mt-6 text-center text-sm text-muted">
        New to FlashForge?{" "}
        <Link href={`/signup${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
