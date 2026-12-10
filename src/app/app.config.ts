import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';

import { routes } from './app.routes';
import { DataService } from './admin/services/data.service';
import { SeoService } from './shared/seo.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideClientHydration(withEventReplay()),
    provideAppInitializer(() => inject(SeoService).init()),
    // Intentionally not returned: bootstrap must not block on a Firestore round
    // trip. Content renders from cached/default data and updates when it lands.
    provideAppInitializer(() => { void inject(DataService).initialize(); })
  ]
};
