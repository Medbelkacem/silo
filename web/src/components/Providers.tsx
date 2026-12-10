"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ApiError, setApiReady } from "@/lib/api/client";

const MOCKING = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

// Start the mock worker once, as early as possible on the client.
if (typeof window !== "undefined" && MOCKING) {
  setApiReady(
    import("@/mocks/browser").then(({ worker }) =>
      worker.start({ onUnhandledFrame: "bypass", quiet: true }).then(() => undefined),
    ),
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
