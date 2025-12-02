import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RiskController } from './risk.controller';
import { RiskService } from './services/risk.service';
import { RiskScoringService } from './services/risk-scoring.service';
import { RiskProfile } from './entities/risk-profile.entity';

@Module({
    imports: [TypeOrmModule.forFeature([RiskProfile])],
    controllers: [RiskController],
    providers: [RiskService, RiskScoringService],
    exports: [RiskService, RiskScoringService],
})
export class RiskModule { }
