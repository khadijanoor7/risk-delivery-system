import { ApiProperty } from '@nestjs/swagger';
import { RiskSegment } from '../../../common/config/deposit.config';

export class RiskFactors {
    @ApiProperty({ example: 45 })
    tripsCompleted: number;

    @ApiProperty({ example: 2 })
    cancellations: number;

    @ApiProperty({ example: 0 })
    disputes: number;

    @ApiProperty({ example: true })
    hasVerifiedID: boolean;

    @ApiProperty({ example: true })
    hasPaymentMethod: boolean;
}

export class RiskScoreResponseDto {
    @ApiProperty({
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    userId: string;

    @ApiProperty({
        enum: RiskSegment,
        example: RiskSegment.LOW_RISK,
    })
    riskSegment: RiskSegment;

    @ApiProperty({ example: 75, description: 'Risk score from 0-100' })
    score: number;

    @ApiProperty({
        example: '2025-12-01T13:58:49Z',
        description: 'ISO 8601 timestamp',
    })
    evaluatedAt: string;

    @ApiProperty({ type: RiskFactors })
    factors: RiskFactors;
}
