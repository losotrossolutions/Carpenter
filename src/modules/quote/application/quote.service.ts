import { Injectable, NotFoundException } from '@nestjs/common';
import { Quote } from '@prisma/client';
import {
  EDGE_BANDING_ORDER,
  HARDWARE_ORDER,
  MATERIAL_ORDER,
} from '../../furniture/domain/catalog-order';
import {
  furnitureToCoreModule,
  toFurnitureCatalog,
} from '../../furniture/domain/furniture-core.mapper';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { CreateQuoteDto } from '../dto/create-quote.dto';
import { UpdateQuoteDto } from '../dto/update-quote.dto';
import { computeFurniturePricing, QuoteWithLines } from '../domain/furniture-pricing';
import { QuoteRepository } from '../domain/quote.repository';

@Injectable()
export class QuoteService {
  constructor(
    private readonly quoteRepository: QuoteRepository,
    private readonly furnitureRepository: FurnitureRepository,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Prices every furniture of the project (one-face area × material price per m², per cut-list
   * piece), upserts the canonical {@link Quote} row and returns it with the priced lines
   * (the lines are not stored).
   */
  async calculateQuote(projectId: string): Promise<QuoteWithLines> {
    await this.ensureProjectExists(projectId);
    const [rows, materials, edgeBandings, hardware] = await Promise.all([
      this.furnitureRepository.findAllByProject(projectId),
      this.prisma.material.findMany({ orderBy: MATERIAL_ORDER }),
      this.prisma.edgeBanding.findMany({ orderBy: EDGE_BANDING_ORDER }),
      this.prisma.hardware.findMany({ orderBy: HARDWARE_ORDER }),
    ]);
    const catalog = toFurnitureCatalog(materials, edgeBandings, hardware);
    const modules = rows.map((row) => furnitureToCoreModule(row, catalog));
    const { lines, total } = computeFurniturePricing(
      modules,
      materials,
      edgeBandings,
      hardware,
    );
    const quote = await this.quoteRepository.upsertByProjectId(projectId, total);
    return { ...quote, lines };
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
