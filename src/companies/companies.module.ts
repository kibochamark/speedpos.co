import { Module } from '@nestjs/common';
import { CompaniesController } from './companies.controller';
import { PlatformCompaniesController } from './platform-companies.controller';
import { CompaniesService } from './companies.service';
import { CommonModule } from 'src/common/common.module';
import { CommonService } from 'src/common/common.service';

@Module({
  controllers: [CompaniesController, PlatformCompaniesController],
  providers: [CompaniesService, CommonService],
  imports: [CommonModule],
})
export class CompaniesModule {}
