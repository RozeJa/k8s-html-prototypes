import type { RouteObject } from 'react-router';
import { AppLayout } from './layout/AppLayout';
import { PrototypeListPage } from './pages/PrototypeListPage';
import { NewPrototypePage } from './pages/NewPrototypePage';
import { PrototypeDetailPage } from './pages/PrototypeDetailPage';
import { NewVersionPage } from './pages/NewVersionPage';
import { HistoryPage } from './pages/HistoryPage';
import { NotFoundPage, RouteErrorPage } from './pages/ErrorPages';

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    // Chyba kterékoli stránky se ukáže v rozvržení, lišta s navigací zůstane.
    errorElement: (
      <AppLayout>
        <RouteErrorPage />
      </AppLayout>
    ),
    children: [
      { path: '/', element: <PrototypeListPage /> },
      { path: '/prototypy/novy', element: <NewPrototypePage /> },
      { path: '/prototypy/:id', element: <PrototypeDetailPage /> },
      { path: '/prototypy/:id/nova-verze', element: <NewVersionPage /> },
      { path: '/historie', element: <HistoryPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
