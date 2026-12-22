import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { IssuedQuote } from '@prisma/client';
import { ClientQuoteService } from '../application/client-quote.service';
import { IssuedQuoteSummary } from '../domain/issued-quote.repository';

/** Issued quotes are never deleted: they are voided. */
@Controller('issued-quotes')
export class IssuedQuoteController {
  constructor(private readonly service: ClientQuoteService) {}

  @Get()
  findAll(@Query('projectId', ParseUUIDPipe) projectId: string): Promise<IssuedQuoteSummary[]> {
    return this.service.findAllByProject(projectId);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<IssuedQuote> {
    return this.service.findOne(id);
  }

  @Post(':id/void')
  @HttpCode(HttpStatus.OK)
  void(@Param('id', ParseUUIDPipe) id: string): Promise<IssuedQuote> {
    return this.service.void(id);
  }
}
