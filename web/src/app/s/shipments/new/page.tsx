import { Suspense } from "react";
import { NewShipmentForm } from "@/components/seller/Shipments";

export default function Page() {
  return (
    <Suspense>
      <NewShipmentForm />
    </Suspense>
  );
}
