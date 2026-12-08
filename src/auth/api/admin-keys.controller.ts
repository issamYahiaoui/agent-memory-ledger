import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseFilters,
} from '@nestjs/common';
import { IssueApiKey, ListApiKeys, RevokeApiKey } from '../application/auth-use-cases.js';
import {
  issueKeyBody,
  keyIdParam,
  listKeysQuery,
  toApiKeyResponse,
  toIssuedKeyResponse,
  type ApiKeyResponse,
  type IssueKeyBody,
  type IssuedKeyResponse,
  type ListKeysQuery,
} from './admin-keys.dto.js';
import { AuthErrorFilter } from './auth-error.filter.js';
import { AdminOnly } from './auth.decorators.js';

/** Tenant key management, behind the admin key. */
@Controller('admin/keys')
@AdminOnly()
@UseFilters(AuthErrorFilter)
export class AdminKeysController {
  constructor(
    private readonly issueKey: IssueApiKey,
    private readonly listKeys: ListApiKeys,
    private readonly revokeKey: RevokeApiKey,
  ) {}

  /** Issues a key for a tenant. The response is the only place the key appears. */
  @Post()
  async issue(@Body({ schema: issueKeyBody }) body: IssueKeyBody): Promise<IssuedKeyResponse> {
    return toIssuedKeyResponse(await this.issueKey.execute(body.tenantId, body.name));
  }

  @Get()
  async list(@Query({ schema: listKeysQuery }) query: ListKeysQuery): Promise<ApiKeyResponse[]> {
    const keys = await this.listKeys.execute(query.tenantId);
    return keys.map(toApiKeyResponse);
  }

  /** Takes effect on the next request made with the key. Revoking again changes nothing. */
  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  async revoke(@Param('id', { schema: keyIdParam }) id: string): Promise<ApiKeyResponse> {
    return toApiKeyResponse(await this.revokeKey.execute(id));
  }
}
