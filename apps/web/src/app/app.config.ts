import { ApplicationConfig, provideExperimentalZonelessChangeDetection } from '@angular/core';
import { IMAGE_LOADER, ImageLoaderConfig } from '@angular/common';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { preferReducedMotion } from './shared/motion';

export const appConfig: ApplicationConfig = {
  providers: [
    provideExperimentalZonelessChangeDetection(),
    { provide: IMAGE_LOADER, useValue: (config: ImageLoaderConfig) => config.src },
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'top' }),
      // Skip view transitions when the user prefers reduced motion.
      ...(preferReducedMotion() ? [] : [withViewTransitions()]),
    ),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
  ],
};
