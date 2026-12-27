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
import { ProductionOrderService } from '../application/production-order.service';
import {
  ProductionOrderDetail,
  ProductionOrderSummary,
} from '../domain/production-order.response';
import { ChangeStatusDto } from '../dto/change-status.dto';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { CreateProductionOrderDto } from '../dto/create-production-order.dto';
import { ProductionOrderQueryDto } from '../dto/production-order-query.dto';
import { UpdateProductionOrderDto } from '../dto/update-production-order.dto';

@Controller('production-orders')
export class ProductionOrderController {
  constructor(private readonly service: ProductionOrderService) {}

  @Post()
  create(@Body() dto: CreateProductionOrderDto): Promise<ProductionOrderDetail> {
    return this.service.create(dto);
  }

  @Get()
  findAll(@Query() query: ProductionOrderQueryDto): Promise<ProductionOrderSummary[]> {
    return this.service.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ProductionOrderDetail> {
    return this.service.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductionOrderDto,
  ): Promise<ProductionOrderDetail> {
    return this.service.update(id, dto);
  }

  @Post(':id/status')
  changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeStatusDto,
  ): Promise<ProductionOrderDetail> {
    return this.service.changeStatus(id, dto);
  }

  @Post(':id/status/undo')
  @HttpCode(HttpStatus.OK)
  undoStatus(@Param('id', ParseUUIDPipe) id: string): Promise<ProductionOrderDetail> {
    return this.service.undoStatus(id);
  }

  @Post(':id/payments')
  addPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePaymentDto,
  ): Promise<ProductionOrderDetail> {
    return this.service.addPayment(id, dto);
  }

  @Delete(':id/payments/:paymentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removePayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
  ): Promise<void> {
    return this.service.removePayment(id, paymentId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.service.remove(id);
  }
}
