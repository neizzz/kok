import type {
  CreateProjectInput,
  ProjectGateway,
  UpdateProjectInput,
} from '../../application/ports/gateways.ts';
import type { Project } from '../../domain/entities/project.ts';
import type { HttpTransport } from './httpTransport.ts';

export class HttpProjectGateway implements ProjectGateway {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  listProjects(): Promise<Project[]> {
    return this.http.request<Project[]>('/api/projects');
  }

  createProject(input: CreateProjectInput): Promise<Project> {
    return this.http.request<Project>('/api/projects', {
      method: 'POST',
      body: input,
    });
  }

  updateProject(projectId: string, input: UpdateProjectInput): Promise<Project> {
    return this.http.request<Project>(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: input,
    });
  }

  deleteProject(projectId: string): Promise<void> {
    return this.http.request<void>(`/api/projects/${projectId}`, {
      method: 'DELETE',
    });
  }
}
