import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { GraphWorkspaceDto } from '../data/graph.models';

@Injectable({ providedIn: 'root' })
export class GraphApi {
  private readonly http = inject(HttpClient);

  workspace(): Observable<GraphWorkspaceDto> {
    return this.http.get<GraphWorkspaceDto>('/api/v1/graph/workspace');
  }
}
