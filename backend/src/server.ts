import http from 'http';
import { env } from './config/env';
import { createApp } from './app';
import { createSocketServer } from './realtime/socket';
import { logger } from './utils/logger';

const server = http.createServer(createApp());
createSocketServer(server);
server.listen(env.PORT, () => logger.info(`API and sockets listening on :${env.PORT}`));
