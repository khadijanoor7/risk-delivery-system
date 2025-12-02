import { Injectable, Inject, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
import {
    DepositTransaction,
    TransactionStatus,
} from '../entities/deposit-transaction.entity';
import { RiskService } from '../../risk/services/risk.service';
import { CheckDepositDto } from '../dto/check-deposit.dto';
import { DepositCheckResponseDto } from '../dto/deposit-check-response.dto';
import { RiskSegment, DepositConfig } from '../../../common/config/deposit.config';

@Injectable()
export class DepositService {
    private readonly logger = new Logger(DepositService.name);
    private readonly depositAmounts: DepositConfig;
    private readonly defaultCurrency: string;

    constructor(
        @InjectRepository(DepositTransaction)
        private readonly depositTransactionRepo: Repository<DepositTransaction>,
        @Inject(CACHE_MANAGER)
        private readonly cacheManager: Cache,
        private readonly riskService: RiskService,
        private readonly configService: ConfigService,
    ) {
        this.depositAmounts = this.configService.get<DepositConfig>(
            'deposit.amounts',
        )!;
        this.defaultCurrency = this.configService.get<string>(
            'deposit.defaultCurrency',
            'USD',
        );
    }

    /**
     * Checks the required deposit amount for a user based on their risk profile.
     *
     * @param dto - Check deposit request
     * @returns Deposit check response
     */
    async checkDeposit(dto: CheckDepositDto): Promise<DepositCheckResponseDto> {
        this.logger.log(`Checking deposit for user ${dto.userId}`);

        // Get or compute risk score
        let riskProfile = await this.riskService.getRiskScore(
            dto.userId,
            dto.forceRecompute,
        );

        if (!riskProfile) {
            throw new NotFoundException(
                `Risk profile not found for user ${dto.userId}. Please compute risk score first.`,
            );
        }

        // Determine deposit amount based on risk segment
        const depositAmount = this.getDepositAmount(
            riskProfile.riskSegment,
            dto.countryCode,
        );

        // Check if result came from cache
        const cacheKey = `risk:score:${dto.userId}`;
        const cached = await this.cacheManager.get(cacheKey);

        return {
            userId: dto.userId,
            riskSegment: riskProfile.riskSegment,
            depositRequired: depositAmount,
            currency: this.defaultCurrency,
            evaluatedAt: riskProfile.lastEvaluatedAt.toISOString(),
            cached: !!cached && !dto.forceRecompute,
        };
    }

    /**
     * Creates a deposit transaction record (idempotent).
     *
     * @param userId - User ID
     * @param riskSegment - Risk segment at booking time
     * @param depositAmount - Deposit amount
     * @param bookingId - Optional booking ID for idempotency
     * @returns Created transaction
     */
    async createDepositTransaction(
        userId: string,
        riskSegment: RiskSegment,
        depositAmount: number,
        bookingId?: string,
    ): Promise<DepositTransaction> {
        // Check for existing transaction (idempotency)
        if (bookingId) {
            const existing = await this.depositTransactionRepo.findOne({
                where: { userId, bookingId },
            });

            if (existing) {
                this.logger.log(
                    `Idempotent: Transaction already exists for booking ${bookingId}`,
                );
                return existing;
            }
        }

        const transactionId = uuidv4();
        const transaction = this.depositTransactionRepo.create({
            transactionId,
            userId,
            riskSegmentAtBooking: riskSegment,
            depositAmount,
            currency: this.defaultCurrency,
            status: TransactionStatus.HELD,
            bookingId,
            heldAt: new Date(),
        });

        await this.depositTransactionRepo.save(transaction);

        this.logger.log(
            `Deposit transaction created: ${transactionId} for user ${userId}`,
        );

        return transaction;
    }

    /**
     * Releases a deposit transaction (idempotent).
     *
     * @param transactionId - Transaction ID
     * @returns Updated transaction
     */
    async releaseDeposit(transactionId: string): Promise<DepositTransaction> {
        const transaction = await this.depositTransactionRepo.findOne({
            where: { transactionId },
        });

        if (!transaction) {
            throw new NotFoundException(
                `Transaction ${transactionId} not found`,
            );
        }

        // Idempotent: already released
        if (transaction.status === TransactionStatus.RELEASED) {
            this.logger.log(
                `Idempotent: Transaction ${transactionId} already released`,
            );
            return transaction;
        }

        // Update status atomically
        transaction.status = TransactionStatus.RELEASED;
        transaction.releasedAt = new Date();

        await this.depositTransactionRepo.save(transaction);

        this.logger.log(`Deposit released: ${transactionId}`);

        return transaction;
    }

    /**
     * Marks a deposit transaction as failed.
     *
     * @param transactionId - Transaction ID
     * @param reason - Failure reason
     * @returns Updated transaction
     */
    async failDeposit(
        transactionId: string,
        reason: string,
    ): Promise<DepositTransaction> {
        const transaction = await this.depositTransactionRepo.findOne({
            where: { transactionId },
        });

        if (!transaction) {
            throw new NotFoundException(
                `Transaction ${transactionId} not found`,
            );
        }

        transaction.status = TransactionStatus.FAILED;
        transaction.failedAt = new Date();
        transaction.failureReason = reason;

        await this.depositTransactionRepo.save(transaction);

        this.logger.error(
            `Deposit failed: ${transactionId} - Reason: ${reason}`,
        );

        return transaction;
    }

    /**
     * Gets deposit amount for a risk segment and optional country.
     * Future: Support country-specific deposit amounts.
     *
     * @param riskSegment - Risk segment
     * @param countryCode - Optional country code
     * @returns Deposit amount
     */
    private getDepositAmount(
        riskSegment: RiskSegment,
        countryCode?: string,
    ): number {
        // Future: Implement country-specific logic
        // For now, use default amounts from config
        return this.depositAmounts[riskSegment];
    }
}
