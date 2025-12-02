import { ApiProperty } from '@nestjs/swagger';
import { RiskSegment } from '../../../common/config/deposit.config';

export class DepositCheckResponseDto {
    @ApiProperty({
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    userId: string;

    @ApiProperty({
        enum: RiskSegment,
        example: RiskSegment.LOW_RISK,
    })
    riskSegment: RiskSegment;

    @ApiProperty({
        example: 100,
        description: 'Deposit amount in cents/smallest currency unit',
    })
    depositRequired: number;

    @ApiProperty({
        example: 'USD',
        description: 'ISO 4217 currency code',
    })
    currency: string;

    @ApiProperty({
        example: '2025-12-01T13:58:49Z',
        description: 'When risk was last evaluated',
    })
    evaluatedAt: string;

    @ApiProperty({
        example: false,
        description: 'Whether result came from cache',
    })
    cached: boolean;
}
