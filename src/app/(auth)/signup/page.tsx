import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupForm } from "@/components/auth/signup-form";
import { InlineSpinner } from "@/components/shared/states";

export const metadata: Metadata = { title: "Create account" };

export default function Page() {
  return (
    <Suspense fallback={<InlineSpinner label="Loading…" />}>
      <SignupForm />
    </Suspense>
  );
}
