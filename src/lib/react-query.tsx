"use client";

import { Feedback } from "@/components/ui/Feedback";
import { WorkspaceControls } from "@/components/ui/WorkspaceControls";
import {
  QueryClient,
  QueryClientProvider,
  useIsFetching,
  useIsMutating,
} from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
});

function RequestProgress() {
  const refreshing = useIsFetching({
    predicate: (query) => query.state.data !== undefined,
  });
  const saving = useIsMutating();
  if (!refreshing && !saving) return null;
  return (
    <div className="load-progress" role="status">
      <span className="sr-only">
        {saving ? "Saving changes" : "Refreshing data"}
      </span>
    </div>
  );
}

export function AppQueryProvider({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <RequestProgress />
      <Feedback />
      <WorkspaceControls />
      {children}
    </QueryClientProvider>
  );
}
