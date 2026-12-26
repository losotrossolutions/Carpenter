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
} from '@nestjs/common';
import { OffcutService } from '../application/offcut.service';
import { CreateOffcutDto } from '../dto/create-offcut.dto';
import { UpdateOffcutDto } from '../dto/update-offcut.dto';

@Controller('offcuts')
export class OffcutController {
  constructor(private readonly offcutService: OffcutService) {}

  @Post()
  create(@Body() dto: CreateOffcutDto) {
    return this.offcutService.create(dto);
  }

  @Get()
  findAll(@Query('materialId', new ParseUUIDPipe({ optional: true })) materialId?: string) {
    return this.offcutService.findAll(materialId);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.offcutService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOffcutDto) {
    return this.offcutService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.offcutService.remove(id);
  }
}
