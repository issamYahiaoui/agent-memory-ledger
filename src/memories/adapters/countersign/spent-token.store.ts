import { Injectable } from '@nestjs/common';
import { SqlDatabase } from '../../../shared/database/sql-database.js';
import { countersignSpentTokens } from '../../../shared/database/schema.js';

/** Remembers which token ids were used. The only state Countersign confirmation needs. */
export abstract class SpentTokenStore {
  /** Records the id and returns true the first time; false if it was already spent. */
  abstract markSpent(jti: string, expiresAt: Date): Promise<boolean>;
}

/** One `INSERT … ON CONFLICT DO NOTHING`: the first confirm wins, across every instance. */
@Injectable()
export class DrizzleSpentTokenStore extends SpentTokenStore {
  constructor(private readonly database: SqlDatabase) {
    super();
  }

  async markSpent(jti: string, expiresAt: Date): Promise<boolean> {
    const inserted = await this.database.db
      .insert(countersignSpentTokens)
      .values({ jti, expiresAt })
      .onConflictDoNothing()
      .returning({ jti: countersignSpentTokens.jti });
    return inserted.length === 1;
  }
}

/** For one process and for tests. */
export class InMemorySpentTokenStore extends SpentTokenStore {
  private readonly spent = new Set<string>();

  markSpent(jti: string): Promise<boolean> {
    if (this.spent.has(jti)) return Promise.resolve(false);
    this.spent.add(jti);
    return Promise.resolve(true);
  }
}
