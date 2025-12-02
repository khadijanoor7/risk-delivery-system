import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';
import { NotFoundException } from '@nestjs/common';
import { DepositService } from './deposit.service';
import { DepositTransaction, TransactionStatus } from '../entities/deposit-transaction.entity';
import { RiskService } from '../../risk/services/risk.service';
import { RiskSegment } from '../../../common/config/deposit.config';

describe('DepositService', () => {
    let service: DepositService;
    let mockRepository: any;
    let mockCacheManager: any;
    let mockRiskService: any;

    beforeEach(async () => {
        mockRepository = {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
        };

        mockCacheManager = {
            get: jest.fn(),
        };

        mockRiskService = {
            getRiskScore: jest.fn(),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                DepositService,
                {
                    provide: getRepositoryToken(DepositTransaction),
                    useValue: mockRepository,
                },
                {
                    provide: CACHE_MANAGER,
                    useValue: mockCacheManager,
                },
                {
                    provide: RiskService,
                    useValue: mockRiskService,
                },
                {
                    provide: ConfigService,
                    useValue: {
                        get: jest.fn((key: string) => {
                            if (key === 'deposit.amounts') {
                                return {
                                    INSIGNIFICANT_RISK: 0,
                                    LOW_RISK: 100,
                                    MEDIUM_RISK: 250,
                                    HIGH_RISK: 500,
                                };
                            }
                            if (key === 'deposit.defaultCurrency') {
                                return 'USD';
                            }
                            return null;
                        }),
                    },
                },
            ],
        }).compile();

        service = module.get<DepositService>(DepositService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('checkDeposit', () => {
        it('should return correct deposit for LOW_RISK user', async () => {
            const dto = {
                userId: '550e8400-e29b-41d4-a716-446655440000',
            };

            const riskProfile = {
                userId: dto.userId,
                riskSegment: RiskSegment.LOW_RISK,
                score: 75,
                lastEvaluatedAt: new Date(),
            };

            mockRiskService.getRiskScore.mockResolvedValue(riskProfile);
            mockCacheManager.get.mockResolvedValue(null);

            const result = await service.checkDeposit(dto);

            expect(result.depositRequired).toBe(100);
            expect(result.riskSegment).toBe(RiskSegment.LOW_RISK);
            expect(result.currency).toBe('USD');
        });

        it('should return 0 deposit for INSIGNIFICANT_RISK user', async () => {
            const dto = {
                userId: '550e8400-e29b-41d4-a716-446655440000',
            };

            const riskProfile = {
                userId: dto.userId,
                riskSegment: RiskSegment.INSIGNIFICANT_RISK,
                score: 95,
                lastEvaluatedAt: new Date(),
            };

            mockRiskService.getRiskScore.mockResolvedValue(riskProfile);

            const result = await service.checkDeposit(dto);

            expect(result.depositRequired).toBe(0);
        });

        it('should throw NotFoundException if risk profile not found', async () => {
            const dto = {
                userId: '550e8400-e29b-41d4-a716-446655440000',
            };

            mockRiskService.getRiskScore.mockResolvedValue(null);

            await expect(service.checkDeposit(dto)).rejects.toThrow(
                NotFoundException,
            );
        });

        it('should indicate cached result', async () => {
            const dto = {
                userId: '550e8400-e29b-41d4-a716-446655440000',
            };

            const riskProfile = {
                userId: dto.userId,
                riskSegment: RiskSegment.LOW_RISK,
                score: 75,
                lastEvaluatedAt: new Date(),
            };

            mockRiskService.getRiskScore.mockResolvedValue(riskProfile);
            mockCacheManager.get.mockResolvedValue({ cached: true });

            const result = await service.checkDeposit(dto);

            expect(result.cached).toBe(true);
        });
    });

    describe('createDepositTransaction', () => {
        it('should create new deposit transaction', async () => {
            const userId = '550e8400-e29b-41d4-a716-446655440000';
            const bookingId = '660e8400-e29b-41d4-a716-446655440000';

            mockRepository.findOne.mockResolvedValue(null);
            mockRepository.create.mockReturnValue({
                userId,
                bookingId,
                status: TransactionStatus.HELD,
            });
            mockRepository.save.mockResolvedValue({
                userId,
                bookingId,
                status: TransactionStatus.HELD,
            });

            const result = await service.createDepositTransaction(
                userId,
                RiskSegment.LOW_RISK,
                100,
                bookingId,
            );

            expect(result.status).toBe(TransactionStatus.HELD);
            expect(mockRepository.save).toHaveBeenCalled();
        });

        it('should return existing transaction (idempotent)', async () => {
            const userId = '550e8400-e29b-41d4-a716-446655440000';
            const bookingId = '660e8400-e29b-41d4-a716-446655440000';

            const existingTransaction = {
                transactionId: '770e8400-e29b-41d4-a716-446655440000',
                userId,
                bookingId,
                status: TransactionStatus.HELD,
            };

            mockRepository.findOne.mockResolvedValue(existingTransaction);

            const result = await service.createDepositTransaction(
                userId,
                RiskSegment.LOW_RISK,
                100,
                bookingId,
            );

            expect(result).toEqual(existingTransaction);
            expect(mockRepository.save).not.toHaveBeenCalled();
        });
    });

    describe('releaseDeposit', () => {
        it('should release held deposit', async () => {
            const transactionId = '770e8400-e29b-41d4-a716-446655440000';

            const transaction = {
                transactionId,
                status: TransactionStatus.HELD,
            };

            mockRepository.findOne.mockResolvedValue(transaction);
            mockRepository.save.mockResolvedValue({
                ...transaction,
                status: TransactionStatus.RELEASED,
            });

            const result = await service.releaseDeposit(transactionId);

            expect(result.status).toBe(TransactionStatus.RELEASED);
            expect(mockRepository.save).toHaveBeenCalled();
        });

        it('should be idempotent for already released deposit', async () => {
            const transactionId = '770e8400-e29b-41d4-a716-446655440000';

            const transaction = {
                transactionId,
                status: TransactionStatus.RELEASED,
            };

            mockRepository.findOne.mockResolvedValue(transaction);

            const result = await service.releaseDeposit(transactionId);

            expect(result.status).toBe(TransactionStatus.RELEASED);
            expect(mockRepository.save).not.toHaveBeenCalled();
        });

        it('should throw NotFoundException if transaction not found', async () => {
            const transactionId = '770e8400-e29b-41d4-a716-446655440000';

            mockRepository.findOne.mockResolvedValue(null);

            await expect(service.releaseDeposit(transactionId)).rejects.toThrow(
                NotFoundException,
            );
        });
    });

    describe('failDeposit', () => {
        it('should mark deposit as failed', async () => {
            const transactionId = '770e8400-e29b-41d4-a716-446655440000';
            const reason = 'Payment gateway error';

            const transaction = {
                transactionId,
                status: TransactionStatus.HELD,
            };

            mockRepository.findOne.mockResolvedValue(transaction);
            mockRepository.save.mockResolvedValue({
                ...transaction,
                status: TransactionStatus.FAILED,
                failureReason: reason,
            });

            const result = await service.failDeposit(transactionId, reason);

            expect(result.status).toBe(TransactionStatus.FAILED);
            expect(result.failureReason).toBe(reason);
        });
    });
});
