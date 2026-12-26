import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Project } from '@prisma/client';
import { CreateProjectDto } from '../dto/create-project.dto';
import { UpdateProjectDto } from '../dto/update-project.dto';
import { ProjectRepository } from '../domain/project.repository';

/** Plain JSON copy of a validated DTO (no class prototypes) for a Json column. */
function toPlain(value: object): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

@Injectable()
export class ProjectService {
  constructor(private readonly projectRepository: ProjectRepository) {}

  create(dto: CreateProjectDto): Promise<Project> {
    return this.projectRepository.create({
      name: dto.name,
      sawKerfM: dto.sawKerfM,
      boardTrimM: dto.boardTrimM,
      clientName: dto.clientName,
      clientPhone: dto.clientPhone,
      clientEmail: dto.clientEmail,
      clientAddress: dto.clientAddress,
      quoteSettings: dto.quoteSettings ? toPlain(dto.quoteSettings) : undefined,
    });
  }

  findAll(): Promise<Project[]> {
    return this.projectRepository.findAll();
  }

  async findOne(id: string): Promise<Project> {
    const project = await this.projectRepository.findById(id);
    if (!project) {
      throw new NotFoundException(`Project with id ${id} not found`);
    }
    return project;
  }

  async update(id: string, dto: UpdateProjectDto): Promise<Project> {
    const current = await this.findOne(id);
    // The stock already consumed belongs to the current choice: it has to be undone first.
    const changesUseStock = dto.useStock !== undefined && dto.useStock !== current.useStock;
    const consumed = `Project with id ${id} has consumed stock: undo it first`;
    if (changesUseStock && current.stockConsumption != null) {
      throw new ConflictException(consumed);
    }
    const { quoteSettings, ...rest } = dto;
    const data = {
      ...rest,
      quoteSettings: quoteSettings ? toPlain(quoteSettings) : undefined,
    };
    if (!changesUseStock) return this.projectRepository.update(id, data);
    // A consumption may commit after the read above: the write itself has to require none.
    const updated = await this.projectRepository.updateUnconsumed(id, data);
    if (!updated) throw new ConflictException(consumed);
    return updated;
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    await this.projectRepository.delete(id);
  }

  private async ensureExists(id: string): Promise<void> {
    const exists = await this.projectRepository.findById(id);
    if (!exists) {
      throw new NotFoundException(`Project with id ${id} not found`);
    }
  }
}
