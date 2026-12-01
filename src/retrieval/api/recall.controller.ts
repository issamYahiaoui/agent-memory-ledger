import { Body, Controller, HttpCode, HttpStatus, Post, UseFilters } from '@nestjs/common';
import { RecallErrorFilter } from './recall-error.filter.js';
import { CurrentTenant } from '../../auth/api/auth.decorators.js';
import { Recall } from '../application/recall.js';
import {
  recallBody,
  toRecallResponse,
  type RecallBody,
  type RecallResponse,
} from './recall.dto.js';

@UseFilters(RecallErrorFilter)
@Controller('recall')
export class RecallController {
  constructor(private readonly recall: Recall) {}

  /** The memories that best answer the query, each with its score breakdown. */
  @Post()
  @HttpCode(HttpStatus.OK)
  async run(
    @CurrentTenant() tenantId: string,
    @Body({ schema: recallBody }) body: RecallBody,
  ): Promise<RecallResponse> {
    return toRecallResponse(await this.recall.execute({ tenantId, ...body }));
  }
}
