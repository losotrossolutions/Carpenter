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
import { HardwareService } from '../application/hardware.service';
import { CreateHardwareDto } from '../dto/create-hardware.dto';
import { UpdateHardwareDto } from '../dto/update-hardware.dto';

@Controller('hardware')
export class HardwareController {
  constructor(private readonly hardwareService: HardwareService) {}

  @Post()
  create(@Body() dto: CreateHardwareDto) {
    return this.hardwareService.create(dto);
  }

  @Get()
  findAll() {
    return this.hardwareService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.hardwareService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHardwareDto) {
    return this.hardwareService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.hardwareService.remove(id);
  }
}
