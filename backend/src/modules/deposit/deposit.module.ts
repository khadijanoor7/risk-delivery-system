import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DepositController } from './deposit.controller';
import { DepositService } from './services/deposit.service';
import { DepositTransaction } from './entities/deposit-transaction.entity';
import { RiskModule } from '../risk/risk.module';

@Module({
    imports: [TypeOrmModule.forFeature([DepositTransaction]), RiskModule],
    controllers: [DepositController],
    providers: [DepositService],
    exports: [DepositService],
})
export class DepositModule { }
