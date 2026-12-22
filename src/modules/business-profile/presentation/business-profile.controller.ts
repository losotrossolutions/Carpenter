import { Body, Controller, Get, Patch } from '@nestjs/common';
import { BusinessProfile } from '@prisma/client';
import { BusinessProfileService } from '../application/business-profile.service';
import { UpdateBusinessProfileDto } from '../dto/update-business-profile.dto';

@Controller('business-profile')
export class BusinessProfileController {
  constructor(private readonly service: BusinessProfileService) {}

  @Get()
  get(): Promise<BusinessProfile> {
    return this.service.get();
  }

  @Patch()
  update(@Body() dto: UpdateBusinessProfileDto): Promise<BusinessProfile> {
    return this.service.update(dto);
  }
}
