import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';

import { PROFILE_FALLBACK, Profile } from '../data/profile';

@Injectable({ providedIn: 'root' })
export class ProfileApi {
  private readonly http = inject(HttpClient);

  get(): Observable<Profile> {
    return this.http.get<Profile>('/api/v1/profile').pipe(catchError(() => of(PROFILE_FALLBACK)));
  }
}
