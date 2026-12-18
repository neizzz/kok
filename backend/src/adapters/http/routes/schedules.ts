import type { FastifyInstance } from 'fastify';
import type { ScheduleUseCases } from '../../../application/useCases/schedules.js';
import { presentJob, presentSchedule } from '../presenters.js';
import {
  listSchedulesQuerySchema,
  scheduleCreateSchema,
  scheduleUpdateSchema,
} from '../schemas.js';

export interface ScheduleRoutesDeps {
  schedules: ScheduleUseCases;
}

export function registerScheduleRoutes(app: FastifyInstance, deps: ScheduleRoutesDeps): void {
  app.get('/api/schedules', async (request) => {
    const query = listSchedulesQuerySchema.parse(request.query);
    const list = await deps.schedules.listSchedules({
      status: query.status,
      blueprintId: query.blueprint_id,
      limit: query.limit,
    });
    return list.map(presentSchedule);
  });

  app.post('/api/schedules', async (request, reply) => {
    const body = scheduleCreateSchema.parse(request.body);
    const created = await deps.schedules.createSchedule({
      blueprintId: body.blueprint_id,
      title: body.title,
      inputs: body.inputs,
      scheduleType: body.schedule_type,
      runAt: body.run_at ? new Date(body.run_at) : null,
      cronExpr: body.cron_expr,
      timezone: body.timezone,
    });
    return reply.status(201).send(presentSchedule(created));
  });

  app.get<{ Params: { scheduleId: string } }>(
    '/api/schedules/:scheduleId',
    async (request) => {
      const schedule = await deps.schedules.getSchedule(request.params.scheduleId);
      return presentSchedule(schedule);
    },
  );

  app.patch<{ Params: { scheduleId: string } }>(
    '/api/schedules/:scheduleId',
    async (request) => {
      const body = scheduleUpdateSchema.parse(request.body);
      const updated = await deps.schedules.updateSchedule(request.params.scheduleId, {
        title: body.title,
        inputs: body.inputs,
        scheduleType: body.schedule_type,
        runAt:
          body.run_at !== undefined
            ? body.run_at
              ? new Date(body.run_at)
              : null
            : undefined,
        cronExpr: body.cron_expr,
        timezone: body.timezone,
      });
      return presentSchedule(updated);
    },
  );

  app.delete<{ Params: { scheduleId: string } }>(
    '/api/schedules/:scheduleId',
    async (request, reply) => {
      await deps.schedules.deleteSchedule(request.params.scheduleId);
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { scheduleId: string } }>(
    '/api/schedules/:scheduleId/pause',
    async (request) => {
      const paused = await deps.schedules.pauseSchedule(request.params.scheduleId);
      return presentSchedule(paused);
    },
  );

  app.post<{ Params: { scheduleId: string } }>(
    '/api/schedules/:scheduleId/resume',
    async (request) => {
      const resumed = await deps.schedules.resumeSchedule(request.params.scheduleId);
      return presentSchedule(resumed);
    },
  );

  app.post<{ Params: { scheduleId: string } }>(
    '/api/schedules/:scheduleId/run-now',
    async (request, reply) => {
      const job = await deps.schedules.runNow(request.params.scheduleId);
      return reply.status(201).send(presentJob(job));
    },
  );
}
