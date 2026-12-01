import { Global, Module } from '@nestjs/common';
import { Database } from './database/database.js';

@Global()
@Module({ providers: [Database], exports: [Database] })
export class SharedModule {}
