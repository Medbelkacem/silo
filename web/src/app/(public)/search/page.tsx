import { Suspense } from "react";
import { SearchView } from "@/components/search/SearchView";
import { ListSkeleton } from "@/components/ui/States";

export default function SearchPage() {
  return (
    <main className="mx-auto max-w-[1180px] px-4 py-6 desk:px-8">
      <Suspense fallback={<ListSkeleton rows={5} />}>
        <SearchView />
      </Suspense>
    </main>
  );
}
