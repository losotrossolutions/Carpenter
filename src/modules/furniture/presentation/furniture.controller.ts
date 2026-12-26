import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { FurnitureService } from '../application/furniture.service';
import { CreateFurnitureDto } from '../dto/create-furniture.dto';
import { UpdateFurnitureDto } from '../dto/update-furniture.dto';

@Controller('furniture')
export class FurnitureController {
  constructor(private readonly furnitureService: FurnitureService) {}

  @Post()
  create(@Body() dto: CreateFurnitureDto) {
    return this.furnitureService.create(dto);
  }

  @Get()
  findAll(@Query('projectId', ParseUUIDPipe) projectId: string) {
    return this.furnitureService.findAllByProject(projectId);
  }

  /** Declared before `:id`, otherwise Nest would match "cut-list" as an id. */
  @Get('cut-list')
  getProjectCutList(@Query('projectId', ParseUUIDPipe) projectId: string) {
    return this.furnitureService.getProjectCutList(projectId);
  }

  /** Declared before `:id`, like `cut-list`. */
  @Get('cut-layout')
  getProjectCutLayout(@Query('projectId', ParseUUIDPipe) projectId: string) {
    return this.furnitureService.getProjectCutLayout(projectId);
  }

  /** Declared before `:id`, like `cut-list`. */
  @Get('labels')
  getProjectLabels(@Query('projectId', ParseUUIDPipe) projectId: string) {
    return this.furnitureService.getProjectLabels(projectId);
  }

  /** Declared before `:id`, like `cut-list`. */
  @Get('cnc-export')
  async getProjectCncExport(@Query('projectId', ParseUUIDPipe) projectId: string) {
    const { fileName, data } = await this.furnitureService.getProjectCncExport(projectId);
    return new StreamableFile(data, {
      type: 'application/zip',
      disposition: `attachment; filename="${fileName}"`,
    });
  }

  /** Declared before `:id`, like `cut-list`. */
  @Get('purchase-order')
  getPurchaseOrder(@Query('projectId', ParseUUIDPipe) projectId: string) {
    return this.furnitureService.getPurchaseOrder(projectId);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.furnitureService.findOne(id);
  }

  @Get(':id/cut-list')
  getCutList(@Param('id', ParseUUIDPipe) id: string) {
    return this.furnitureService.getCutList(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFurnitureDto) {
    return this.furnitureService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.furnitureService.remove(id);
  }
}
