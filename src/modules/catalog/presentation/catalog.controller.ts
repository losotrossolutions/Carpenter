import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { CatalogService } from '../application/catalog.service';
import { CreatePriceAdjustmentDto } from '../dto/create-price-adjustment.dto';
import { PriceChangesQueryDto } from '../dto/price-changes-query.dto';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  /** 201 for a real adjustment, 200 for a dry run (nothing is created). */
  @Post('price-adjustments')
  createAdjustment(
    @Body() dto: CreatePriceAdjustmentDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (dto.dryRun) response.status(HttpStatus.OK);
    return this.catalogService.createAdjustment(dto);
  }

  @Get('price-adjustments')
  findAdjustments() {
    return this.catalogService.findAdjustments();
  }

  /** 200: it changes existing prices, it creates no resource of its own. */
  @Post('price-adjustments/:id/undo')
  @HttpCode(HttpStatus.OK)
  undoAdjustment(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.undoAdjustment(id);
  }

  @Get('price-changes')
  findPriceChanges(@Query() query: PriceChangesQueryDto) {
    return this.catalogService.findPriceChanges(query);
  }

  @Get('price-changes/latest')
  findLatestPriceChanges() {
    return this.catalogService.findLatestPriceChanges();
  }
}
