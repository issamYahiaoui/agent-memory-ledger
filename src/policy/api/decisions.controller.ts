import { Controller, Get, Query } from '@nestjs/common';
import { SubjectId, TenantId } from '../../memories/domain/value-objects.js';
import { CurrentTenant } from '../../memories/api/tenant.decorator.js';
import { ListDecisions } from '../application/apply-policy.js';
import {
  listDecisionsQuery,
  toDecisionResponse,
  type DecisionResponse,
  type ListDecisionsQuery,
} from './decision.dto.js';

/** The decision ledger, read-only: decisions are only ever written by the policy. */
@Controller('decisions')
export class DecisionsController {
  constructor(private readonly listDecisions: ListDecisions) {}

  @Get()
  async list(
    @CurrentTenant() tenantId: string,
    @Query({ schema: listDecisionsQuery }) query: ListDecisionsQuery,
  ): Promise<DecisionResponse[]> {
    const decisions = await this.listDecisions.execute(
      TenantId(tenantId),
      SubjectId(query.subjectId),
    );
    return decisions.map(toDecisionResponse);
  }
}
