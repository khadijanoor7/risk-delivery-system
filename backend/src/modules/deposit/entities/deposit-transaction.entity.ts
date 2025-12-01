import {
    Entity,
    Column,
    PrimaryGeneratedColumn,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';
import { RiskSegment } from '../../../common/config/deposit.config';

export enum TransactionStatus {
    PENDING = 'pending',
    HELD = 'held',
    RELEASED = 'released',
    FAILED = 'failed',
}

@Entity('deposit_transactions')
@Index(['transactionId'], { unique: true })
@Index(['userId'])
@Index(['status'])
@Index(['createdAt'])
@Index(['bookingId'])
export class DepositTransaction {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'uuid', name: 'transaction_id', unique: true })
    transactionId: string;

    @Column({ type: 'uuid', name: 'user_id' })
    userId: string;

    @Column({
        type: 'varchar',
        length: 50,
        name: 'risk_segment_at_booking',
    })
    riskSegmentAtBooking: RiskSegment;

    @Column({ type: 'int', name: 'deposit_amount' })
    depositAmount: number;

    @Column({ type: 'varchar', length: 3, default: 'USD' })
    currency: string;

    @Column({
        type: 'varchar',
        length: 20,
        default: TransactionStatus.HELD,
    })
    status: TransactionStatus;

    @Column({ type: 'varchar', length: 2, name: 'country_code', nullable: true })
    countryCode: string | null;

    @Column({ type: 'uuid', name: 'booking_id', nullable: true })
    bookingId: string | null;

    @Column({
        type: 'timestamp with time zone',
        name: 'held_at',
        nullable: true,
    })
    heldAt: Date | null;

    @Column({
        type: 'timestamp with time zone',
        name: 'released_at',
        nullable: true,
    })
    releasedAt: Date | null;

    @Column({
        type: 'timestamp with time zone',
        name: 'failed_at',
        nullable: true,
    })
    failedAt: Date | null;

    @Column({ type: 'text', name: 'failure_reason', nullable: true })
    failureReason: string | null;

    @CreateDateColumn({
        type: 'timestamp with time zone',
        name: 'created_at',
    })
    createdAt: Date;

    @UpdateDateColumn({
        type: 'timestamp with time zone',
        name: 'updated_at',
    })
    updatedAt: Date;
}
