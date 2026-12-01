import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { InlineSpinner } from "@/components/shared/states";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return (
    <Suspense fallback={<InlineSpinner label="Loading…" />}>
      <LoginForm />
    </Suspense>
  );
}
