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
import { RiskService } from './services/risk.service';
import { ComputeRiskDto } from './dto/compute-risk.dto';
import { RiskScoreResponseDto } from './dto/risk-score-response.dto';

@ApiTags('risk')
@Controller('risk')
export class RiskController {
    constructor(private readonly riskService: RiskService) { }

    @Post('compute')
    @HttpCode(HttpStatus.OK)
    @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
    @ApiOperation({
        summary: 'Compute user risk score',
        description:
            'Computes and returns the user risk segment based on activity factors',
    })
    @ApiResponse({
        status: 200,
        description: 'Risk score computed successfully',
        type: RiskScoreResponseDto,
    })
    @ApiResponse({
        status: 400,
        description: 'Invalid input parameters',
    })
    @ApiResponse({
        status: 500,
        description: 'Internal server error',
    })
    async computeRisk(
        @Body() dto: ComputeRiskDto,
    ): Promise<RiskScoreResponseDto> {
        return this.riskService.computeRiskScore(dto);
    }
}
