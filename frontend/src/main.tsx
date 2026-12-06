import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router';
import './fonts.css';
import { AppProviders } from './AppProviders';
import { routes } from './routes';

async function start() {
  // Pro vývoj FE bez backendu a snímky obrazovky: VITE_MSW=true npm run dev
  if (import.meta.env.DEV && import.meta.env.VITE_MSW === 'true') {
    const { worker } = await import('./test/browser');
    await worker.start({ onUnhandledFrame: 'bypass' });
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProviders queryClient={queryClient}>
        <RouterProvider router={createBrowserRouter(routes)} />
      </AppProviders>
    </StrictMode>,
  );
}

void start();
