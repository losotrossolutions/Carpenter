import { Module } from '@nestjs/common';
import { ProjectService } from './application/project.service';
import { ProjectRepository } from './domain/project.repository';
import { PrismaProjectRepository } from './infrastructure/prisma-project.repository';
import { ProjectController } from './presentation/project.controller';

@Module({
  controllers: [ProjectController],
  providers: [
    ProjectService,
    {
      provide: ProjectRepository,
      useClass: PrismaProjectRepository,
    },
  ],
  exports: [ProjectService],
})
export class ProjectModule {}
