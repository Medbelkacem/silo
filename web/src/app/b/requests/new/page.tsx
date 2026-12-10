import { Suspense } from "react";
import { NewRequestForm } from "@/components/market/Requests";

export default function Page() {
  return (
    <Suspense>
      <NewRequestForm />
    </Suspense>
  );
}
