import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export type AiCoreProcessState = 'up' | 'down' | 'no-access';

export interface AiCoreProcessStatus {
  id: string;
  state: AiCoreProcessState;
  latencyMs?: number | null;
}

export interface AiCoreStatus {
  enabled: boolean;
  mode: 'off' | 'mgmt' | 'gateway';
  ok: boolean;
  checkedAt: string;
  processes: AiCoreProcessStatus[];
  routed: string[];
}

@Injectable({ providedIn: 'root' })
export class EcosystemApi {
  private readonly http = inject(HttpClient);

  aiCoreStatus(): Observable<AiCoreStatus> {
    return this.http.get<AiCoreStatus>('/api/v1/ecosystem/ai-core');
  }
}
