import { Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { IssuedQuote } from '@prisma/client';
import { ClientQuotePreview, ClientQuoteService } from '../application/client-quote.service';

@Controller('projects/:projectId/client-quote')
export class ClientQuoteController {
  constructor(private readonly service: ClientQuoteService) {}

  @Get()
  preview(@Param('projectId', ParseUUIDPipe) projectId: string): Promise<ClientQuotePreview> {
    return this.service.preview(projectId);
  }

  @Post('issue')
  issue(@Param('projectId', ParseUUIDPipe) projectId: string): Promise<IssuedQuote> {
    return this.service.issue(projectId);
  }
}
