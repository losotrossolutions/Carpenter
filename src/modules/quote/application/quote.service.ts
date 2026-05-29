import { Injectable, NotFoundException } from '@nestjs/common';
import { Quote } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CreateQuoteDto } from '../dto/create-quote.dto';
import { UpdateQuoteDto } from '../dto/update-quote.dto';
import { computeProjectTotalFromModules, ModulePricingInput } from '../domain/pricing.engine';
import { QuoteRepository } from '../domain/quote.repository';

@Injectable()
export class QuoteService {
  constructor(
    private readonly quoteRepository: QuoteRepository,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Sums (width×height×depth)×materialPrice for all modules in the project’s rooms,
   * then upserts the canonical {@link Quote} row for that project.
   */
  async calculateQuote(projectId: string): Promise<Quote> {
    await this.ensureProjectExists(projectId);
    const modules = await this.prisma.module.findMany({
      where: { room: { projectId } },
      include: { material: true },
    });
    const inputs: ModulePricingInput[] = modules.map((m) => ({
      width: m.width,
      height: m.height,
      depth: m.depth,
      materialUnitPrice: m.material.price,
    }));
    const total = computeProjectTotalFromModules(inputs);
    return this.quoteRepository.upsertByProjectId(projectId, total);
  }

  async create(dto: CreateQuoteDto): Promise<Quote> {
    await this.ensureProjectExists(dto.projectId);
    return this.quoteRepository.create({
      projectId: dto.projectId,
      totalPrice: dto.totalPrice,
    });
  }

  findAll(): Promise<Quote[]> {
    return this.quoteRepository.findAll();
  }

  async findOne(id: string): Promise<Quote> {
    const quote = await this.quoteRepository.findById(id);
    if (!quote) {
      throw new NotFoundException(`Quote with id ${id} not found`);
    }
    return quote;
  }

  async update(id: string, dto: UpdateQuoteDto): Promise<Quote> {
    await this.ensureExists(id);
    if (dto.projectId) {
      await this.ensureProjectExists(dto.projectId);
    }
    return this.quoteRepository.update(id, dto);
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    await this.quoteRepository.delete(id);
  }

  private async ensureExists(id: string): Promise<void> {
    const exists = await this.quoteRepository.findById(id);
    if (!exists) {
      throw new NotFoundException(`Quote with id ${id} not found`);
    }
  }

  private async ensureProjectExists(projectId: string): Promise<void> {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException(`Project with id ${projectId} not found`);
    }
  }
}
