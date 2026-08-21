import { lazy, Suspense } from "react";
import { createBrowserRouter } from "react-router";

import { BootSplash, RootError, RootLayout } from "@/routes/root";
import { historyLoader, rootLoader, paneLoader, PANE_ROUTE_ID, ROOT_ROUTE_ID } from "@/lib/loaders";

const HomeRoute = lazy(() => import("@/routes/home").then((m) => ({ default: m.HomeRoute })));
const SpaceRoute = lazy(() => import("@/routes/space").then((m) => ({ default: m.SpaceRoute })));
const DetailRoute = lazy(() => import("@/routes/detail").then((m) => ({ default: m.DetailRoute })));
const HistoryRoute = lazy(() => import("@/routes/history").then((m) => ({ default: m.HistoryRoute })));
const SettingsRoute = lazy(() => import("@/routes/settings").then((m) => ({ default: m.SettingsRoute })));

const RouteFallback = () => (
  <div className="flex items-center justify-center py-16 text-muted-foreground">
    <span className="text-sm">Loading…</span>
  </div>
);

// We don't use view transitions. React Router persists an "applied view transitions" map to
// sessionStorage ("remix-router-transitions") and replays a phantom same-location transition on every
// revalidation for any path it once saw a `viewTransition: true` navigation from. A device that ran an
// older Collie build (which did use them) can carry a stale entry that fires
// document.startViewTransition on every poll. Clear it on boot — our code never repopulates it. The
// `:root { view-transition-name: none }` in index.css is the belt to this: even a stray transition
// then captures nothing, so there's no visible flicker regardless of this key's name.
try {
  sessionStorage.removeItem("remix-router-transitions");
} catch {
  // sessionStorage access can throw in locked-down / private contexts — ignore.
}

// Created once at module scope so the idle-lock in App can unmount/remount RouterProvider without
// losing the current location (the router instance retains it; loaders re-run fresh on remount).
export const router = createBrowserRouter([
  {
    id: ROOT_ROUTE_ID,
    path: "/",
    loader: rootLoader,
    element: <RootLayout />,
    // Catches render-phase errors and loader throws (e.g. a missing :paneId) so a component bug
    // shows a recoverable screen instead of React Router's blank default.
    errorElement: <RootError />,
    HydrateFallback: BootSplash,
    children: [
      { index: true, element: <Suspense fallback={<RouteFallback />}><HomeRoute /></Suspense> },
      { path: "space/:spaceId", element: <Suspense fallback={<RouteFallback />}><SpaceRoute /></Suspense> },
      { path: "settings", element: <Suspense fallback={<RouteFallback />}><SettingsRoute /></Suspense> },
      // Named, so RootLayout can ask for THIS route's data by id (react-router hands back undefined
      // whenever it isn't the active route) — see the "last seen" note there.
      { id: PANE_ROUTE_ID, path: "pane/:paneId", loader: paneLoader, element: <Suspense fallback={<RouteFallback />}><DetailRoute /></Suspense> },
      {
        path: "pane/:paneId/history",
        loader: historyLoader,
        element: <Suspense fallback={<RouteFallback />}><HistoryRoute /></Suspense>,
        // Opt OUT of the poll loop. revalidate() re-runs every active loader, and a transcript can be
        // hundreds of turns — re-pulling it every 1.5s would be pure waste, and it would fight the
        // view's own "load older" paging by resetting the page under it. History is fetched on
        // navigation; the view pages back through it with direct api calls.
        shouldRevalidate: () => false,
      },
    ],
  },
]);
