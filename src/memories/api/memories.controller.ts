import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ForgetMemory } from '../application/forget-memory.js';
import {
  AddMemory,
  GetMemory,
  GetMemoryHistory,
  ListMemories,
} from '../application/memory-use-cases.js';
import {
  addMemoryBody,
  forgetMemoryBody,
  toForgetResponse,
  type ForgetMemoryBody,
  type ForgetMemoryResponse,
  listMemoriesQuery,
  memoryIdParam,
  toLedgerEventResponse,
  toMemoryResponse,
  type AddMemoryBody,
  type LedgerEventResponse,
  type ListMemoriesQuery,
  type MemoryResponse,
} from './memory.dto.js';
import { CurrentTenant } from '../../auth/api/auth.decorators.js';

@Controller('memories')
export class MemoriesController {
  constructor(
    private readonly addMemory: AddMemory,
    private readonly getMemory: GetMemory,
    private readonly listMemories: ListMemories,
    private readonly getHistory: GetMemoryHistory,
    private readonly forgetMemory: ForgetMemory,
  ) {}

  @Post()
  async add(
    @CurrentTenant() tenantId: string,
    @Body({ schema: addMemoryBody }) body: AddMemoryBody,
  ): Promise<MemoryResponse> {
    return toMemoryResponse(await this.addMemory.execute({ tenantId, ...body }));
  }

  @Get()
  async list(
    @CurrentTenant() tenantId: string,
    @Query({ schema: listMemoriesQuery }) query: ListMemoriesQuery,
  ): Promise<MemoryResponse[]> {
    const memories = await this.listMemories.execute({ tenantId, ...query });
    return memories.map(toMemoryResponse);
  }

  @Get(':id')
  async get(
    @CurrentTenant() tenantId: string,
    @Param('id', { schema: memoryIdParam }) id: string,
  ): Promise<MemoryResponse> {
    return toMemoryResponse(await this.getMemory.execute(tenantId, id));
  }

  @Get(':id/events')
  async history(
    @CurrentTenant() tenantId: string,
    @Param('id', { schema: memoryIdParam }) id: string,
  ): Promise<LedgerEventResponse[]> {
    const events = await this.getHistory.execute(tenantId, id);
    return events.map(toLedgerEventResponse);
  }

  /**
   * Destructive, so two calls: without `confirmationToken` it returns a preview and a token;
   * with the token it erases the content and keeps the ledger entry with the reason.
   */
  @Post(':id/forget')
  @HttpCode(HttpStatus.OK)
  async forget(
    @CurrentTenant() tenantId: string,
    @Param('id', { schema: memoryIdParam }) id: string,
    @Body({ schema: forgetMemoryBody }) body: ForgetMemoryBody,
  ): Promise<ForgetMemoryResponse> {
    return toForgetResponse(await this.forgetMemory.execute({ tenantId, memoryId: id, ...body }));
  }
}
