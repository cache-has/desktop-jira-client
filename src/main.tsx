import React from "react";
import ReactDOM from "react-dom/client";
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { RouterProvider, createHashRouter } from "react-router-dom";
import { routes } from "./routes";
import { JiraHttpError } from "./lib/jira/client";
import { useAccounts } from "./store/accounts";
import "./index.css";

const queryClient = new QueryClient({
  // Flag the active account when any request comes back 401 (expired/revoked token).
  queryCache: new QueryCache({
    onError: (error) => {
      if (error instanceof JiraHttpError && error.status === 401) {
        const { activeId, setAuthError } = useAccounts.getState();
        if (activeId) setAuthError(activeId, true);
      }
    },
  }),
  defaultOptions: {
    // Refetch when the desktop window regains focus so changes made elsewhere
    // (e.g. in the Jira website) show up promptly.
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
  },
});

const router = createHashRouter(routes);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </React.StrictMode>,
);
