import {
    IsUUID,
    IsString,
    IsBoolean,
    IsOptional,
    Length,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CheckDepositDto {
    @ApiProperty({
        description: 'User unique identifier',
        example: '550e8400-e29b-41d4-a716-446655440000',
    })
    @IsUUID('4', { message: 'userId must be a valid UUID' })
    userId: string;

    @ApiPropertyOptional({
        description: 'ISO 3166-1 alpha-2 country code',
        example: 'US',
        minLength: 2,
        maxLength: 2,
    })
    @IsOptional()
    @IsString()
    @Length(2, 2, { message: 'countryCode must be 2 characters' })
    countryCode?: string;

    @ApiPropertyOptional({
        description: 'Force recomputation of risk score',
        example: false,
        default: false,
    })
    @IsOptional()
    @IsBoolean()
    forceRecompute?: boolean;
}
