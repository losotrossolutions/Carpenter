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
} from '@nestjs/common';
import { EdgeBandingService } from '../application/edge-banding.service';
import { CreateEdgeBandingDto } from '../dto/create-edge-banding.dto';
import { UpdateEdgeBandingDto } from '../dto/update-edge-banding.dto';

@Controller('edge-bandings')
export class EdgeBandingController {
  constructor(private readonly edgeBandingService: EdgeBandingService) {}

  @Post()
  create(@Body() dto: CreateEdgeBandingDto) {
    return this.edgeBandingService.create(dto);
  }

  @Get()
  findAll() {
    return this.edgeBandingService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.edgeBandingService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEdgeBandingDto) {
    return this.edgeBandingService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.edgeBandingService.remove(id);
  }
}
