import type { Project } from '../../domain/entities/project.ts';
import type {
  CreateProjectInput,
  ProjectGateway,
  UpdateProjectInput,
} from '../ports/gateways.ts';
import type { NotifierPort } from '../ports/notifier.ts';

export class ProjectUseCases {
  private readonly projectGateway: ProjectGateway;
  private readonly notifier: NotifierPort;

  constructor(projectGateway: ProjectGateway, notifier: NotifierPort) {
    this.projectGateway = projectGateway;
    this.notifier = notifier;
  }

  listProjects(): Promise<Project[]> {
    return this.projectGateway.listProjects();
  }

  async createProject(input: CreateProjectInput): Promise<Project> {
    const created = await this.projectGateway.createProject(input);
    this.notifier.success(`'${created.name}' 프로젝트를 생성했습니다.`);
    return created;
  }

  async updateProject(projectId: string, input: UpdateProjectInput): Promise<Project> {
    const updated = await this.projectGateway.updateProject(projectId, input);
    this.notifier.success(`'${updated.name}' 프로젝트를 수정했습니다.`);
    return updated;
  }

  async deleteProject(projectId: string, projectName?: string): Promise<void> {
    await this.projectGateway.deleteProject(projectId);
    const label = projectName ? `'${projectName}' 프로젝트를` : '프로젝트를';
    this.notifier.info(`${label} 삭제했습니다. 소속 컨텐츠는 미분류로 이동했습니다.`);
  }
}
