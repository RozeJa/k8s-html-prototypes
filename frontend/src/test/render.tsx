import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import { RouterProvider, createMemoryRouter, type RouteObject } from 'react-router';
import { AppProviders } from '../AppProviders';
import { routes } from '../routes';

/**
 * Vykreslí celou aplikaci na dané cestě, se stejnými providery jako v main.tsx.
 * `extraPages` přidá stránky do rozvržení, např. komponentu, která při vykreslení selže.
 */
export function renderApp(path = '/', ...extraPages: RouteObject[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  const [root, ...rest] = routes;
  const appRoutes = extraPages.length
    ? [{ ...root, children: [...extraPages, ...(root.children ?? [])] } as RouteObject, ...rest]
    : routes;
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const user = userEvent.setup();
  const view = render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...view, user, router, queryClient };
}
