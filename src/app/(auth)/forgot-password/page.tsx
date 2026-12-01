import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/auth/forgot-form";
import { InlineSpinner } from "@/components/shared/states";

export const metadata: Metadata = { title: "Reset password" };

export default function Page() {
  return (
    <Suspense fallback={<InlineSpinner label="Loading…" />}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
