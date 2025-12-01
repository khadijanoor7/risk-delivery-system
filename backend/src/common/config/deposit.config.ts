import { registerAs } from '@nestjs/config';

export enum RiskSegment {
    INSIGNIFICANT_RISK = 'INSIGNIFICANT_RISK',
    LOW_RISK = 'LOW_RISK',
    MEDIUM_RISK = 'MEDIUM_RISK',
    HIGH_RISK = 'HIGH_RISK',
}

export interface DepositConfig {
    [RiskSegment.INSIGNIFICANT_RISK]: number;
    [RiskSegment.LOW_RISK]: number;
    [RiskSegment.MEDIUM_RISK]: number;
    [RiskSegment.HIGH_RISK]: number;
}

export default registerAs('deposit', () => ({
    amounts: {
        [RiskSegment.INSIGNIFICANT_RISK]: parseInt(
            process.env.DEPOSIT_INSIGNIFICANT_RISK || '0',
            10,
        ),
        [RiskSegment.LOW_RISK]: parseInt(process.env.DEPOSIT_LOW_RISK || '100', 10),
        [RiskSegment.MEDIUM_RISK]:
            parseInt(process.env.DEPOSIT_MEDIUM_RISK || '250', 10),
        [RiskSegment.HIGH_RISK]: parseInt(process.env.DEPOSIT_HIGH_RISK || '500', 10),
    } as DepositConfig,
    defaultCurrency: process.env.DEFAULT_CURRENCY || 'USD',
    riskScoreCacheTtl:
        parseInt(process.env.RISK_SCORE_CACHE_TTL || '86400', 10),
}));
