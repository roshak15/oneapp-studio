import React from 'react';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { createAppRoutes } from './routes';

let cachedRouter: ReturnType<typeof createBrowserRouter> | null = null;

function getBrowserRouter() {
  if (!cachedRouter) {
    cachedRouter = createBrowserRouter(createAppRoutes(), {
      basename: import.meta.env.BASE_URL,
    });
  }
  return cachedRouter;
}

export const AppRouter: React.FC = () => {
  return <RouterProvider router={getBrowserRouter()} />;
};
