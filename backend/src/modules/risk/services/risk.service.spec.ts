import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';
import { RiskService } from './risk.service';
import { RiskScoringService } from './risk-scoring.service';
import { RiskProfile } from '../entities/risk-profile.entity';
import { RiskSegment } from '../../../common/config/deposit.config';

describe('RiskService', () => {
    let service: RiskService;
    let mockRepository: any;
    let mockCacheManager: any;
    let mockScoringService: any;

    beforeEach(async () => {
        mockRepository = {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
        };

        mockCacheManager = {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
        };

        mockScoringService = {
            computeRiskScore: jest.fn(),
            isScoreStale: jest.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                RiskService,
                {
                    provide: getRepositoryToken(RiskProfile),
                    useValue: mockRepository,
                },
                {
                    provide: CACHE_MANAGER,
                    useValue: mockCacheManager,
                },
                {
                    provide: RiskScoringService,
                    useValue: mockScoringService,
                },
                {
                    provide: ConfigService,
                    useValue: {
                        get: jest.fn().mockReturnValue(86400),
                    },
                },
            ],
        }).compile();

        service = module.get<RiskService>(RiskService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('computeRiskScore', () => {
        it('should compute and save new risk profile', async () => {
            const dto = {
                userId: '550e8400-e29b-41d4-a716-446655440000',
                tripsCompleted: 10,
                cancellations: 1,
                disputes: 0,
                hasVerifiedID: true,
                hasPaymentMethod: true,
            };

            mockScoringService.computeRiskScore.mockReturnValue({
                riskSegment: RiskSegment.LOW_RISK,
                score: 75,
            });

            mockRepository.findOne.mockResolvedValue(null);
            mockRepository.create.mockReturnValue({ ...dto });
            mockRepository.save.mockResolvedValue({ ...dto });

            const result = await service.computeRiskScore(dto);

            expect(result.riskSegment).toBe(RiskSegment.LOW_RISK);
            expect(result.score).toBe(75);
            expect(mockRepository.save).toHaveBeenCalled();
            expect(mockCacheManager.set).toHaveBeenCalled();
        });

        it('should update existing risk profile', async () => {
            const dto = {
                userId: '550e8400-e29b-41d4-a716-446655440000',
                tripsCompleted: 20,
                cancellations: 1,
                disputes: 0,
                hasVerifiedID: true,
                hasPaymentMethod: true,
            };

            const existingProfile = {
                id: 1,
                userId: dto.userId,
                riskSegment: RiskSegment.MEDIUM_RISK,
                score: 50,
                tripsCompleted: 10,
            };

            mockScoringService.computeRiskScore.mockReturnValue({
                riskSegment: RiskSegment.LOW_RISK,
                score: 75,
            });

            mockRepository.findOne.mockResolvedValue(existingProfile);
            mockRepository.save.mockResolvedValue({ ...existingProfile, ...dto });

            const result = await service.computeRiskScore(dto);

            expect(result.riskSegment).toBe(RiskSegment.LOW_RISK);
            expect(mockRepository.save).toHaveBeenCalled();
        });
    });

    describe('getRiskScore', () => {
        it('should return cached risk score', async () => {
            const userId = '550e8400-e29b-41d4-a716-446655440000';
            const cachedData = {
                riskSegment: RiskSegment.LOW_RISK,
                score: 75,
                evaluatedAt: new Date().toISOString(),
            };

            const profile = {
                userId,
                riskSegment: RiskSegment.LOW_RISK,
                score: 75,
                lastEvaluatedAt: new Date(),
            };

            mockCacheManager.get.mockResolvedValue(cachedData);
            mockRepository.findOne.mockResolvedValue(profile);

            const result = await service.getRiskScore(userId);

            expect(result).toEqual(profile);
            expect(mockCacheManager.get).toHaveBeenCalled();
        });

        it('should return null if profile not found', async () => {
            const userId = '550e8400-e29b-41d4-a716-446655440000';

            mockCacheManager.get.mockResolvedValue(null);
            mockRepository.findOne.mockResolvedValue(null);

            const result = await service.getRiskScore(userId);

            expect(result).toBeNull();
        });

        it('should skip cache when forceRecompute is true', async () => {
            const userId = '550e8400-e29b-41d4-a716-446655440000';
            const profile = {
                userId,
                riskSegment: RiskSegment.LOW_RISK,
                score: 75,
                lastEvaluatedAt: new Date(),
            };

            mockRepository.findOne.mockResolvedValue(profile);

            await service.getRiskScore(userId, true);

            expect(mockCacheManager.get).not.toHaveBeenCalled();
        });
    });

    describe('invalidateCache', () => {
        it('should delete cache entry', async () => {
            const userId = '550e8400-e29b-41d4-a716-446655440000';

            await service.invalidateCache(userId);

            expect(mockCacheManager.del).toHaveBeenCalledWith(
                `risk:score:${userId}`,
            );
        });
    });
});
