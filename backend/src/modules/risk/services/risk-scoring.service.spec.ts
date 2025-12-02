import { Test, TestingModule } from '@nestjs/testing';
import { RiskScoringService } from './risk-scoring.service';
import { RiskSegment } from '../../../common/config/deposit.config';

describe('RiskScoringService', () => {
    let service: RiskScoringService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [RiskScoringService],
        }).compile();

        service = module.get<RiskScoringService>(RiskScoringService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('computeRiskScore', () => {
        it('should return INSIGNIFICANT_RISK for excellent user profile', () => {
            const result = service.computeRiskScore({
                tripsCompleted: 50,
                cancellations: 0,
                disputes: 0,
                hasVerifiedID: true,
                hasPaymentMethod: true,
            });

            expect(result.riskSegment).toBe(RiskSegment.INSIGNIFICANT_RISK);
            expect(result.score).toBeGreaterThanOrEqual(80);
        });

        it('should return LOW_RISK for good user profile', () => {
            const result = service.computeRiskScore({
                tripsCompleted: 10,
                cancellations: 2,
                disputes: 0,
                hasVerifiedID: true,
                hasPaymentMethod: true,
            });

            expect(result.riskSegment).toBe(RiskSegment.LOW_RISK);
            expect(result.score).toBeGreaterThanOrEqual(60);
            expect(result.score).toBeLessThan(80);
        });

        it('should return MEDIUM_RISK for average user profile', () => {
            const result = service.computeRiskScore({
                tripsCompleted: 5,
                cancellations: 4,
                disputes: 0,
                hasVerifiedID: true,
                hasPaymentMethod: false,
            });

            expect(result.riskSegment).toBe(RiskSegment.MEDIUM_RISK);
            expect(result.score).toBeGreaterThanOrEqual(40);
            expect(result.score).toBeLessThan(60);
        });

        it('should return HIGH_RISK for poor user profile', () => {
            const result = service.computeRiskScore({
                tripsCompleted: 2,
                cancellations: 5,
                disputes: 2,
                hasVerifiedID: false,
                hasPaymentMethod: false,
            });

            expect(result.riskSegment).toBe(RiskSegment.HIGH_RISK);
            expect(result.score).toBeLessThan(40);
        });

        it('should heavily penalize disputes', () => {
            const withoutDispute = service.computeRiskScore({
                tripsCompleted: 10,
                cancellations: 0,
                disputes: 0,
                hasVerifiedID: true,
                hasPaymentMethod: true,
            });

            const withDispute = service.computeRiskScore({
                tripsCompleted: 10,
                cancellations: 0,
                disputes: 1,
                hasVerifiedID: true,
                hasPaymentMethod: true,
            });

            expect(withoutDispute.score - withDispute.score).toBe(15);
        });

        it('should cap trip bonus at maximum', () => {
            const result = service.computeRiskScore({
                tripsCompleted: 100, // Way more than max bonus
                cancellations: 0,
                disputes: 0,
                hasVerifiedID: true,
                hasPaymentMethod: true,
            });

            // Base (50) + Max trips (30) + ID (15) + Payment (10) = 105, capped at 100
            expect(result.score).toBe(100);
        });

        it('should never return score below 0', () => {
            const result = service.computeRiskScore({
                tripsCompleted: 0,
                cancellations: 20,
                disputes: 10,
                hasVerifiedID: false,
                hasPaymentMethod: false,
            });

            expect(result.score).toBeGreaterThanOrEqual(0);
        });

        it('should reward verified ID', () => {
            const withoutID = service.computeRiskScore({
                tripsCompleted: 10,
                cancellations: 0,
                disputes: 0,
                hasVerifiedID: false,
                hasPaymentMethod: false,
            });

            const withID = service.computeRiskScore({
                tripsCompleted: 10,
                cancellations: 0,
                disputes: 0,
                hasVerifiedID: true,
                hasPaymentMethod: false,
            });

            expect(withID.score - withoutID.score).toBe(15);
        });

        it('should reward payment method', () => {
            const withoutPayment = service.computeRiskScore({
                tripsCompleted: 10,
                cancellations: 0,
                disputes: 0,
                hasVerifiedID: false,
                hasPaymentMethod: false,
            });

            const withPayment = service.computeRiskScore({
                tripsCompleted: 10,
                cancellations: 0,
                disputes: 0,
                hasVerifiedID: false,
                hasPaymentMethod: true,
            });

            expect(withPayment.score - withoutPayment.score).toBe(10);
        });
    });

    describe('isScoreStale', () => {
        it('should return false for recent score', () => {
            const recentDate = new Date();
            expect(service.isScoreStale(recentDate, 24)).toBe(false);
        });

        it('should return true for old score', () => {
            const oldDate = new Date();
            oldDate.setHours(oldDate.getHours() - 25); // 25 hours ago
            expect(service.isScoreStale(oldDate, 24)).toBe(true);
        });

        it('should respect custom max age', () => {
            const date = new Date();
            date.setHours(date.getHours() - 10); // 10 hours ago
            expect(service.isScoreStale(date, 12)).toBe(false);
            expect(service.isScoreStale(date, 8)).toBe(true);
        });
    });
});
