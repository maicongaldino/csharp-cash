import { InjectionToken, type Signal } from '@angular/core';

export const MOVIMENTO = new InjectionToken<{ readonly reduzido: Signal<boolean> }>('Movimento');
