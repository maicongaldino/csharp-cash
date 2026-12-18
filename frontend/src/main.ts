import { ACESSO_FINANCEIRO } from './app/core/persistence/acesso-financeiro';
import { MOVIMENTO } from './app/design-system/movimento';
import { MovimentoService } from './app/core/services/movimento.service';
import { COPIAS_SEGURANCA } from './app/shared/models/copias-seguranca';
import { acessoCopias } from './app/core/backup/copias-seguranca';
import { bootstrapApplication } from '@angular/platform-browser';
import { LOCALE_ID, isDevMode } from '@angular/core';
import { provideZoneChangeDetection } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app/app.component';
import { APP_ROUTES } from './app/app.routes';
import { SqliteService } from './app/core/persistence/sqlite/sqlite.service';
import 'zone.js';
import { provideServiceWorker } from '@angular/service-worker';

registerLocaleData(localePt);

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(APP_ROUTES),
    SqliteService,
    { provide: ACESSO_FINANCEIRO, useExisting: SqliteService },
    { provide: MOVIMENTO, useExisting: MovimentoService },
    { provide: COPIAS_SEGURANCA, useValue: acessoCopias },
    provideZoneChangeDetection({ eventCoalescing: true, runCoalescing: true }),
    { provide: LOCALE_ID, useValue: 'pt' },
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
}).catch((err) => console.error(err));
