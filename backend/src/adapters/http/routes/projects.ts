import type { FastifyInstance } from 'fastify';
import type { ProjectUseCases } from '../../../application/useCases/projects.js';
import { presentProject } from '../presenters.js';
import { createProjectSchema, updateProjectSchema } from '../schemas.js';

export interface ProjectRoutesDeps {
  projects: ProjectUseCases;
}

export function registerProjectRoutes(app: FastifyInstance, deps: ProjectRoutesDeps): void {
  app.get('/api/projects', async () => {
    const projects = await deps.projects.listProjects();
    return projects.map(presentProject);
  });

  app.post('/api/projects', async (request, reply) => {
    const body = createProjectSchema.parse(request.body);
    const project = await deps.projects.createProject({
      name: body.name,
      description: body.description,
      color: body.color,
    });
    return reply.status(201).send(presentProject(project));
  });

  app.get<{ Params: { projectId: string } }>('/api/projects/:projectId', async (request) => {
    const project = await deps.projects.getProject(request.params.projectId);
    return presentProject(project);
  });

  app.patch<{ Params: { projectId: string } }>('/api/projects/:projectId', async (request) => {
    const body = updateProjectSchema.parse(request.body);
    const project = await deps.projects.updateProject(request.params.projectId, {
      name: body.name,
      description: body.description,
      color: body.color,
    });
    return presentProject(project);
  });

  app.delete<{ Params: { projectId: string } }>(
    '/api/projects/:projectId',
    async (request, reply) => {
      await deps.projects.deleteProject(request.params.projectId);
      return reply.status(204).send();
    },
  );
}
