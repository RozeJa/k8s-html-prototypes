import { Module } from '@nestjs/common';
import { ConfigController } from './config.controller';
import { HistoryController } from './history.controller';
import { PrototypesController } from './prototypes.controller';

@Module({ controllers: [ConfigController, PrototypesController, HistoryController] })
export class ApiModule {}
