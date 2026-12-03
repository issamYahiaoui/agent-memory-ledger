import { Global, Module } from '@nestjs/common';
import { Database } from './database/database.js';
import { SqlDatabase } from './database/sql-database.js';

@Global()
@Module({
  providers: [Database, { provide: SqlDatabase, useExisting: Database }],
  exports: [Database, SqlDatabase],
})
export class SharedModule {}
