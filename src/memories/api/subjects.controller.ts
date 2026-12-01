import { Controller, Get } from '@nestjs/common';
import { CurrentTenant } from '../../auth/api/auth.decorators.js';
import { ListSubjects } from '../application/memory-use-cases.js';

export interface SubjectResponse {
  subjectId: string;
  activeMemories: number;
  totalMemories: number;
  lastUpdatedAt: string;
}

@Controller('subjects')
export class SubjectsController {
  constructor(private readonly listSubjects: ListSubjects) {}

  /** Every subject the tenant holds memories about, most recently updated first. */
  @Get()
  async list(@CurrentTenant() tenantId: string): Promise<SubjectResponse[]> {
    const subjects = await this.listSubjects.execute(tenantId);
    return subjects.map((s) => ({ ...s, lastUpdatedAt: s.lastUpdatedAt.toISOString() }));
  }
}
