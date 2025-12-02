import {
    Controller,
    Post,
    Body,
    HttpCode,
    HttpStatus,
    ValidationPipe,
    UsePipes,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { DepositService } from './services/deposit.service';
import { CheckDepositDto } from './dto/check-deposit.dto';
import { DepositCheckResponseDto } from './dto/deposit-check-response.dto';

@ApiTags('deposit')
@Controller('deposit')
export class DepositController {
    constructor(private readonly depositService: DepositService) { }

    @Post('check')
    @HttpCode(HttpStatus.OK)
    @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
    @ApiOperation({
        summary: 'Check required deposit amount',
        description:
            'Determines the required deposit amount based on user risk profile',
    })
    @ApiResponse({
        status: 200,
        description: 'Deposit amount determined successfully',
        type: DepositCheckResponseDto,
    })
    @ApiResponse({
        status: 400,
        description: 'Invalid input parameters',
    })
    @ApiResponse({
        status: 404,
        description: 'User risk profile not found',
    })
    @ApiResponse({
        status: 500,
        description: 'Internal server error',
    })
    async checkDeposit(
        @Body() dto: CheckDepositDto,
    ): Promise<DepositCheckResponseDto> {
        return this.depositService.checkDeposit(dto);
    }
}
