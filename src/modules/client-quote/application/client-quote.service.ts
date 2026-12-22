import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IssuedQuote, Prisma } from '@prisma/client';
import {
  estimateLaborMinutes,
  furnitureQuoteDetail,
  furnitureQuoteNames,
  resolveQuoteSettings,
} from '@core/clientQuote';
import type {
  BusinessDefaults,
  LaborEstimate,
  LaborRates,
  QuoteSettings,
} from '@core/clientQuote';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { BusinessProfileService } from '../../business-profile/application/business-profile.service';
import {
  furnitureToCoreModule,
  toFurnitureCatalog,
} from '../../furniture/domain/furniture-core.mapper';
import { FurnitureRepository } from '../../furniture/domain/furniture.repository';
import {
  buildClientQuoteDocument,
  ClientQuoteDocumentStrings,
  computeClientQuoteDecimal,
  laborMinutesDecimal,
} from '../../quote/domain/client-quote';
import { computeFurniturePricing } from '../../quote/domain/furniture-pricing';
import {
  IssuedQuoteRepository,
  IssuedQuoteSummary,
} from '../domain/issued-quote.repository';

/** Largest value of a Decimal(12,2) column. */
const MAX_TOTAL = new Prisma.Decimal('9999999999.99');

/** Labor of one furniture: the estimate, the manual override and the minutes used. */
export type FurnitureLabor = LaborEstimate & {
  furnitureId: string;
  description: string;
  /** Minutes set by hand; null = the estimate is used. */
  override: number | null;
};

export type ClientQuotePreview = {
  document: ClientQuoteDocumentStrings;
  /** Money as strings with 2 decimals. */
  internal: {
    materialsCost: string;
    laborCost: string;
    laborMinutes: number;
    profit: string;
    marginOnPricePct: number;
  };
  labor: FurnitureLabor[];
};

@Injectable()
export class ClientQuoteService {
  constructor(
    private readonly issuedQuoteRepository: IssuedQuoteRepository,
    private readonly furnitureRepository: FurnitureRepository,
    private readonly businessProfileService: BusinessProfileService,
    private readonly prisma: PrismaService,
  ) {}

  /** Preview of the client quote with today's prices; nothing is stored. */
  async preview(projectId: string): Promise<ClientQuotePreview> {
    const { preview } = await this.compute(projectId, new Date(), null);
    return preview;
  }

  /** Recomputes everything now and stores the frozen document. */
  async issue(projectId: string): Promise<IssuedQuote> {
    const issuedAt = new Date();
    const { preview, furnitureCount, extrasCount, total } = await this.compute(
      projectId,
      issuedAt,
      issuedAt.toISOString(),
    );
    if (furnitureCount === 0 && extrasCount === 0) {
      throw new BadRequestException('The project has no furniture or extras to quote');
    }
    if (total.greaterThan(MAX_TOTAL)) {
      throw new BadRequestException('The quote total exceeds the maximum supported amount');
    }
    return this.issuedQuoteRepository.create({
      projectId,
      issuedAt,
      validUntil: new Date(preview.document.validUntil),
      total,
      document: JSON.parse(JSON.stringify(preview.document)) as Prisma.InputJsonObject,
    });
  }

  async findAllByProject(projectId: string): Promise<IssuedQuoteSummary[]> {
    await this.ensureProjectExists(projectId);
    return this.issuedQuoteRepository.findAllByProject(projectId);
  }

  async findOne(id: string): Promise<IssuedQuote> {
    const quote = await this.issuedQuoteRepository.findById(id);
    if (!quote) {
      throw new NotFoundException(`IssuedQuote with id ${id} not found`);
    }
    return quote;
  }

  async void(id: string): Promise<IssuedQuote> {
    const voided = await this.issuedQuoteRepository.voidIfActive(id);
    if (voided) return voided;
    await this.findOne(id);
    throw new ConflictException(`IssuedQuote with id ${id} is already void`);
  }

  private async compute(projectId: string, baseDate: Date, issuedAt: string | null) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException(`Project with id ${projectId} not found`);
    }
    const [rows, materials, edgeBandings, hardware, profile] = await Promise.all([
      this.furnitureRepository.findAllByProject(projectId),
      this.prisma.material.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
      this.prisma.edgeBanding.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
      this.prisma.hardware.findMany({ orderBy: [{ kind: 'asc' }, { name: 'asc' }, { id: 'asc' }] }),
      this.businessProfileService.get(),
    ]);
    const catalog = toFurnitureCatalog(materials, edgeBandings, hardware);
    const modules = rows.map((row) => furnitureToCoreModule(row, catalog));
    const pricing = computeFurniturePricing(modules, materials, edgeBandings, hardware);
    const rates: LaborRates = {
      minutesPerPiece: profile.minutesPerPiece,
      minutesPerEdgeMeter: profile.minutesPerEdgeMeter,
      minutesPerHardware: profile.minutesPerHardware,
    };
    const defaults: BusinessDefaults = {
      ...rates,
      laborRatePerHour: profile.laborRatePerHour.toNumber(),
      marginPct: profile.marginPct.toNumber(),
      vatRate: profile.vatRate.toNumber(),
      validityDays: profile.validityDays,
      paymentTerms: profile.paymentTerms,
      deliveryTerms: profile.deliveryTerms,
    };
    const settings = resolveQuoteSettings(
      project.quoteSettings as unknown as QuoteSettings | null,
      defaults,
    );
    const names = furnitureQuoteNames(modules);
    const labor: FurnitureLabor[] = [];
    const furniture = modules.map((mod, i) => {
      const estimate = estimateLaborMinutes(mod, catalog, rates);
      const override = rows[i].laborMinutesOverride ?? null;
      labor.push({
        ...estimate,
        furnitureId: mod.id,
        description: names[mod.id],
        override,
      });
      return {
        id: mod.id,
        description: names[mod.id],
        detail: furnitureQuoteDetail(mod, catalog),
        materialsCost: pricing.byFurniture[mod.id] ?? new Prisma.Decimal(0),
        laborMinutes:
          override !== null
            ? new Prisma.Decimal(override)
            : laborMinutesDecimal(estimate, rates),
      };
    });
    const totals = computeClientQuoteDecimal({ furniture, settings });
    const document = buildClientQuoteDocument({
      number: null,
      issuedAt,
      baseDate,
      business: {
        name: profile.name,
        taxId: profile.taxId,
        phone: profile.phone,
        email: profile.email,
        address: profile.address,
        logoDataUrl: profile.logoDataUrl,
      },
      client: {
        name: project.clientName,
        phone: project.clientPhone,
        email: project.clientEmail,
        address: project.clientAddress,
      },
      projectName: project.name,
      totals,
      settings,
    });
    const { internal } = totals;
    return {
      furnitureCount: rows.length,
      extrasCount: settings.extras.length,
      total: totals.total,
      preview: {
        document,
        internal: {
          materialsCost: internal.materialsCost.toFixed(2),
          laborCost: internal.laborCost.toFixed(2),
          laborMinutes: internal.laborMinutes.toNumber(),
          profit: internal.profit.toFixed(2),
          marginOnPricePct: internal.marginOnPricePct,
        },
        labor,
      } satisfies ClientQuotePreview,
    };
  }

  private async ensureProjectExists(projectId: string): Promise<void> {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException(`Project with id ${projectId} not found`);
    }
  }
}
