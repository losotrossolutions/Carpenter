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
import { ModuleItemService } from '../application/module-item.service';
import { CreateModuleItemDto } from '../dto/create-module-item.dto';
import { UpdateModuleItemDto } from '../dto/update-module-item.dto';

@Controller('modules')
export class ModuleItemController {
  constructor(private readonly moduleItemService: ModuleItemService) {}

  @Post()
  create(@Body() dto: CreateModuleItemDto) {
    return this.moduleItemService.create(dto);
  }

  @Get()
  findAll() {
    return this.moduleItemService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.moduleItemService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateModuleItemDto) {
    return this.moduleItemService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.moduleItemService.remove(id);
  }
}
