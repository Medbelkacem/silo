import { Suspense } from "react";
import { SignupFlow } from "@/components/auth/SignupFlow";
import { ListSkeleton } from "@/components/ui/States";

export default function SignupPage() {
  return (
    <main className="mx-auto flex max-w-[520px] flex-col gap-6 px-4 py-10">
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <SignupFlow />
      </Suspense>
    </main>
  );
}
