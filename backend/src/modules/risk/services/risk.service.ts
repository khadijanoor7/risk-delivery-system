import { Injectable, Inject, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { ConfigService } from '@nestjs/config';
import { RiskProfile } from '../entities/risk-profile.entity';
import { RiskScoringService, RiskFactors } from './risk-scoring.service';
import { ComputeRiskDto } from '../dto/compute-risk.dto';
import { RiskScoreResponseDto } from '../dto/risk-score-response.dto';

@Injectable()
export class RiskService {
    private readonly logger = new Logger(RiskService.name);
    private readonly cacheTtl: number;

    constructor(
        @InjectRepository(RiskProfile)
        private readonly riskProfileRepo: Repository<RiskProfile>,
        @Inject(CACHE_MANAGER)
        private readonly cacheManager: Cache,
        private readonly riskScoringService: RiskScoringService,
        private readonly configService: ConfigService,
    ) {
        this.cacheTtl = this.configService.get<number>(
            'deposit.riskScoreCacheTtl',
            86400,
        );
    }

    /**
     * Computes and stores the risk score for a user.
     * Results are cached in Redis and persisted to PostgreSQL.
     *
     * @param dto - User risk factors
     * @returns Risk score response
     */
    async computeRiskScore(
        dto: ComputeRiskDto,
    ): Promise<RiskScoreResponseDto> {
        this.logger.log(`Computing risk score for user ${dto.userId}`);

        // Compute risk score using scoring service
        const riskFactors: RiskFactors = {
            tripsCompleted: dto.tripsCompleted,
            cancellations: dto.cancellations,
            disputes: dto.disputes,
            hasVerifiedID: dto.hasVerifiedID,
            hasPaymentMethod: dto.hasPaymentMethod,
        };

        const { riskSegment, score } =
            this.riskScoringService.computeRiskScore(riskFactors);

        // Save or update risk profile in database
        const now = new Date();
        let riskProfile = await this.riskProfileRepo.findOne({
            where: { userId: dto.userId },
        });

        if (riskProfile) {
            // Update existing profile
            riskProfile.riskSegment = riskSegment;
            riskProfile.score = score;
            riskProfile.tripsCompleted = dto.tripsCompleted;
            riskProfile.cancellations = dto.cancellations;
            riskProfile.disputes = dto.disputes;
            riskProfile.hasVerifiedID = dto.hasVerifiedID;
            riskProfile.hasPaymentMethod = dto.hasPaymentMethod;
            riskProfile.lastEvaluatedAt = now;
        } else {
            // Create new profile
            riskProfile = this.riskProfileRepo.create({
                userId: dto.userId,
                riskSegment,
                score,
                tripsCompleted: dto.tripsCompleted,
                cancellations: dto.cancellations,
                disputes: dto.disputes,
                hasVerifiedID: dto.hasVerifiedID,
                hasPaymentMethod: dto.hasPaymentMethod,
                lastEvaluatedAt: now,
            });
        }

        await this.riskProfileRepo.save(riskProfile);

        // Cache the result
        const cacheKey = this.getCacheKey(dto.userId);
        await this.cacheManager.set(
            cacheKey,
            {
                riskSegment,
                score,
                evaluatedAt: now.toISOString(),
            },
            this.cacheTtl * 1000, // Convert to milliseconds
        );

        this.logger.log(
            `Risk score computed: ${riskSegment} (${score}) for user ${dto.userId}`,
        );

        return {
            userId: dto.userId,
            riskSegment,
            score,
            evaluatedAt: now.toISOString(),
            factors: riskFactors,
        };
    }

    /**
     * Retrieves cached or fresh risk score for a user.
     *
     * @param userId - User ID
     * @param forceRecompute - Force recomputation even if cached
     * @returns Risk profile or null if not found
     */
    async getRiskScore(
        userId: string,
        forceRecompute: boolean = false,
    ): Promise<RiskProfile | null> {
        // Check cache first (unless force recompute)
        if (!forceRecompute) {
            const cacheKey = this.getCacheKey(userId);
            const cached = await this.cacheManager.get<any>(cacheKey);

            if (cached) {
                this.logger.log(`Cache hit for user ${userId}`);
                // Still fetch from DB to get full profile
                const profile = await this.riskProfileRepo.findOne({
                    where: { userId },
                });
                return profile;
            }
        }

        // Fetch from database
        const profile = await this.riskProfileRepo.findOne({
            where: { userId },
        });

        if (!profile) {
            this.logger.warn(`No risk profile found for user ${userId}`);
            return null;
        }

        // Check if score is stale
        if (this.riskScoringService.isScoreStale(profile.lastEvaluatedAt)) {
            this.logger.log(`Risk score is stale for user ${userId}`);
            // Could trigger async recomputation here
        }

        // Cache the result
        const cacheKey = this.getCacheKey(userId);
        await this.cacheManager.set(
            cacheKey,
            {
                riskSegment: profile.riskSegment,
                score: profile.score,
                evaluatedAt: profile.lastEvaluatedAt.toISOString(),
            },
            this.cacheTtl * 1000,
        );

        return profile;
    }

    /**
     * Invalidates cached risk score for a user.
     *
     * @param userId - User ID
     */
    async invalidateCache(userId: string): Promise<void> {
        const cacheKey = this.getCacheKey(userId);
        await this.cacheManager.del(cacheKey);
        this.logger.log(`Cache invalidated for user ${userId}`);
    }

    /**
     * Generates cache key for user risk score.
     *
     * @param userId - User ID
     * @returns Cache key
     */
    private getCacheKey(userId: string): string {
        return `risk:score:${userId}`;
    }
}
