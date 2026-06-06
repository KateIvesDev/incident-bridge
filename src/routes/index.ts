import { Application } from 'express';
import dynatraceRoutes from './dynatrace';
import slackRoutes from './slack';
import cronRoutes from './cron';
import statusRoutes from './status';
import demoRoutes from './demo';
import { requireAuth } from '../middlewares/auth';

export const setupRoutes = (app: Application) => {
  app.use('/dynatrace', dynatraceRoutes);
  app.use('/slack', slackRoutes);
  app.use('/cron', cronRoutes);
  app.use('/api', requireAuth, statusRoutes);
  app.use('/api/demo', requireAuth, demoRoutes);
};
