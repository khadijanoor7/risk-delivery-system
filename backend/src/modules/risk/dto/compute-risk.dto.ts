import {
    IsUUID,
    IsInt,
    IsBoolean,
    Min,
    IsNotEmpty,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ComputeRiskDto {
    @ApiProperty({
        description: 'User unique identifier',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    @IsUUID('4', { message: 'userId must be a valid UUID' })
    @IsNotEmpty()
    userId: string;

    @ApiProperty({
        description: 'Number of completed trips',
        example: 45,
        minimum: 0,
    })
    @IsInt({ message: 'tripsCompleted must be an integer' })
    @Min(0, { message: 'tripsCompleted must be non-negative' })
    tripsCompleted: number;

    @ApiProperty({
        description: 'Number of cancellations',
        example: 2,
        minimum: 0,
    })
    @IsInt({ message: 'cancellations must be an integer' })
    @Min(0, { message: 'cancellations must be non-negative' })
    cancellations: number;

    @ApiProperty({
        description: 'Number of disputes',
        example: 0,
        minimum: 0,
    })
    @IsInt({ message: 'disputes must be an integer' })
    @Min(0, { message: 'disputes must be non-negative' })
    disputes: number;

    @ApiProperty({
        description: 'Whether user has verified ID',
        example: true,
    })
    @IsBoolean({ message: 'hasVerifiedID must be a boolean' })
    hasVerifiedID: boolean;

    @ApiProperty({
        description: 'Whether user has added payment method',
        example: true,
    })
    @IsBoolean({ message: 'hasPaymentMethod must be a boolean' })
    hasPaymentMethod: boolean;
}
