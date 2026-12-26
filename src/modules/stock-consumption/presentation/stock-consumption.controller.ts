import { Body, Controller, Delete, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  StockConsumptionService,
  UndoStockConsumptionResult,
} from '../application/stock-consumption.service';
import { ConsumeResult } from '../domain/stock-consumption.repository';
import { CreateStockConsumptionDto } from '../dto/create-stock-consumption.dto';

@Controller('projects/:projectId/stock-consumption')
export class StockConsumptionController {
  constructor(private readonly service: StockConsumptionService) {}

  @Post()
  consume(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateStockConsumptionDto,
  ): Promise<ConsumeResult> {
    return this.service.consume(projectId, dto);
  }

  @Delete()
  undo(@Param('projectId', ParseUUIDPipe) projectId: string): Promise<UndoStockConsumptionResult> {
    return this.service.undo(projectId);
  }
}
