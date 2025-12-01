import {
    Entity,
    Column,
    PrimaryGeneratedColumn,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';
import { RiskSegment } from '../../../common/config/deposit.config';

@Entity('risk_profiles')
@Index(['userId'], { unique: true })
@Index(['lastEvaluatedAt'])
@Index(['riskSegment'])
export class RiskProfile {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'uuid', name: 'user_id', unique: true })
    userId: string;

    @Column({
        type: 'varchar',
        length: 50,
        name: 'risk_segment',
    })
    riskSegment: RiskSegment;

    @Column({ type: 'int' })
    score: number;

    @Column({ type: 'int', name: 'trips_completed', default: 0 })
    tripsCompleted: number;

    @Column({ type: 'int', default: 0 })
    cancellations: number;

    @Column({ type: 'int', default: 0 })
    disputes: number;

    @Column({ type: 'boolean', name: 'has_verified_id', default: false })
    hasVerifiedID: boolean;

    @Column({ type: 'boolean', name: 'has_payment_method', default: false })
    hasPaymentMethod: boolean;

    @Column({
        type: 'timestamp with time zone',
        name: 'last_evaluated_at',
        default: () => 'CURRENT_TIMESTAMP',
    })
    lastEvaluatedAt: Date;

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
