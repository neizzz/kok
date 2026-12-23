import { normalizeProjectName, Project } from '../../domain/entities/project.js';
import { ConflictError, NotFoundError } from '../../domain/errors.js';
import type { JobRepository, ProjectRepository } from '../ports/repositories.js';
import type { Clock, IdGenerator } from '../ports/system.js';

export interface CreateProjectInput {
  name: string;
  description?: string | null;
  color?: string | null;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string | null;
  color?: string | null;
}

export class ProjectUseCases {
  constructor(
    private readonly projectRepo: ProjectRepository,
    private readonly jobRepo: JobRepository,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
  ) {}

  async listProjects(): Promise<Project[]> {
    return this.projectRepo.list();
  }

  async getProject(projectId: string): Promise<Project> {
    const project = await this.projectRepo.findById(projectId);
    if (!project) {
      throw new NotFoundError(`Project '${projectId}' not found`);
    }
    return project;
  }

  async createProject(input: CreateProjectInput): Promise<Project> {
    const now = this.clock.now();
    const project = Project.create({
      id: this.idGen.nextId(),
      name: input.name,
      description: input.description,
      color: input.color,
      now,
    });

    const existing = await this.projectRepo.findByNormalizedName(project.normalizedName);
    if (existing) {
      throw new ConflictError(`같은 이름의 프로젝트('${existing.name}')가 이미 존재합니다.`);
    }

    await this.projectRepo.insert(project);
    return project;
  }

  async updateProject(projectId: string, input: UpdateProjectInput): Promise<Project> {
    const existing = await this.projectRepo.findById(projectId);
    if (!existing) {
      throw new NotFoundError(`Project '${projectId}' not found`);
    }

    const updated = existing.update({
      name: input.name,
      description: input.description,
      color: input.color,
      now: this.clock.now(),
    });

    if (updated.normalizedName !== existing.normalizedName) {
      const duplicate = await this.projectRepo.findByNormalizedName(updated.normalizedName);
      if (duplicate && duplicate.id !== existing.id) {
        throw new ConflictError(`같은 이름의 프로젝트('${duplicate.name}')가 이미 존재합니다.`);
      }
    }

    await this.projectRepo.update(updated);
    return updated;
  }

  async deleteProject(projectId: string): Promise<void> {
    const existing = await this.projectRepo.findById(projectId);
    if (!existing) {
      throw new NotFoundError(`Project '${projectId}' not found`);
    }

    await this.jobRepo.clearProjectId(projectId, this.clock.now());
    await this.projectRepo.delete(projectId);
  }

  async resolveOrCreateProject(params: {
    projectId?: string | null;
    projectName?: string | null;
  }): Promise<Project | null> {
    const trimmedId = params.projectId?.trim() ?? '';
    const trimmedName = params.projectName?.trim() ?? '';

    if (trimmedId) {
      const byId = await this.projectRepo.findById(trimmedId);
      if (byId) {
        return byId;
      }
      if (!trimmedName) {
        throw new NotFoundError(`Project '${trimmedId}' not found`);
      }
    }

    if (trimmedName) {
      const normalized = normalizeProjectName(trimmedName);
      const byName = await this.projectRepo.findByNormalizedName(normalized);
      if (byName) {
        return byName;
      }

      const created = Project.create({
        id: this.idGen.nextId(),
        name: trimmedName,
        now: this.clock.now(),
      });
      await this.projectRepo.insert(created);
      return created;
    }

    return null;
  }
}
