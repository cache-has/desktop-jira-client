import type { RouteObject } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { HomePage } from "./features/home/HomePage";
import { AccountsPage } from "./features/accounts/AccountsPage";
import { BoardPage } from "./features/boards/BoardPage";
import { BacklogPage } from "./features/boards/BacklogPage";
import { SearchPage } from "./features/search/SearchPage";
import { TimelinePage } from "./features/timeline/TimelinePage";

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "search", element: <SearchPage /> },
      { path: "timeline", element: <TimelinePage /> },
      { path: "boards/:boardId", element: <BoardPage /> },
      { path: "boards/:boardId/backlog", element: <BacklogPage /> },
      { path: "settings/accounts", element: <AccountsPage /> },
    ],
  },
];
