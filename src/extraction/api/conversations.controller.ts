import { Body, Controller, Post } from '@nestjs/common';
import { CurrentTenant } from '../../memories/api/tenant.decorator.js';
import { IngestConversation } from '../application/ingest-conversation.js';
import {
  ingestConversationBody,
  toIngestResponse,
  type IngestConversationBody,
  type IngestConversationResponse,
} from './conversation.dto.js';

@Controller('conversations')
export class ConversationsController {
  constructor(private readonly ingest: IngestConversation) {}

  /** Extracts facts from the turns and returns the policy decision taken for each. */
  @Post()
  async ingestConversation(
    @CurrentTenant() tenantId: string,
    @Body({ schema: ingestConversationBody }) body: IngestConversationBody,
  ): Promise<IngestConversationResponse> {
    return toIngestResponse(await this.ingest.execute({ tenantId, ...body }));
  }
}
