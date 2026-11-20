import { createElement } from 'react';
import { type RouteObject } from 'react-router-dom';
import { AppShell } from './AppShell';
import { StudentShell } from './StudentShell';
import { RouteErrorBoundary } from './ErrorBoundary';
import {
  CreateWorkspacePage,
  LessonEditPage,
  LessonPresentPage,
  LessonSharePage,
  LibraryLessonsPage,
  LibraryMatrixPage,
  NotFoundPage,
  RootRedirect,
  SettingsRoutePage,
  StudentLabPage,
  StudentPlayLanding,
  StudentQuizPage,
  StudentReadPage,
} from './RoutePages';

export function createAppRoutes(): RouteObject[] {
  return [
    {
      path: '/',
      element: createElement(RootRedirect),
      errorElement: createElement(RouteErrorBoundary),
    },
    {
      element: createElement(AppShell),
      errorElement: createElement(RouteErrorBoundary),
      children: [
        {
          path: '/library',
          element: createElement(LibraryLessonsPage),
        },
        {
          path: '/curriculum',
          element: createElement(LibraryMatrixPage),
        },
        {
          path: '/create',
          element: createElement(CreateWorkspacePage),
        },
        {
          path: '/lessons/:lessonId/edit',
          element: createElement(LessonEditPage),
        },
        {
          path: '/lessons/:lessonId/present',
          element: createElement(LessonPresentPage),
        },
        {
          path: '/lessons/:lessonId/share',
          element: createElement(LessonSharePage),
        },
        {
          path: '/settings',
          element: createElement(SettingsRoutePage),
        },
      ],
    },
    {
      path: '/play',
      element: createElement(StudentShell),
      errorElement: createElement(RouteErrorBoundary),
      children: [
        {
          index: true,
          element: createElement(StudentPlayLanding),
        },
        {
          path: 'quiz/:quizIdOrPin',
          element: createElement(StudentQuizPage),
        },
        {
          path: 'lab',
          element: createElement(StudentLabPage),
        },
        {
          path: 'lab/:packId',
          element: createElement(StudentLabPage),
        },
        {
          path: 'read/:shareId',
          element: createElement(StudentReadPage),
        },
      ],
    },
    {
      path: '*',
      element: createElement(NotFoundPage),
      errorElement: createElement(RouteErrorBoundary),
    },
  ];
}
