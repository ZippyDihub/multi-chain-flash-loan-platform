import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/reset-form";
import { InlineSpinner } from "@/components/shared/states";

export const metadata: Metadata = { title: "Choose a new password" };

export default function Page() {
  return (
    <Suspense fallback={<InlineSpinner label="Loading…" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
