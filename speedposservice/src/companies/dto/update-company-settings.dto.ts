import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export class UpdateCompanySettingsDto {
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  dayCutoffTime?: string;

  @IsOptional()
  @IsBoolean()
  requireDayCloseBeforeSales?: boolean;

  @IsOptional()
  @IsBoolean()
  allowNegativeStock?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  defaultReorderLevel?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  defaultCommissionRate?: number;

  @IsOptional()
  @IsBoolean()
  commissionClawbackOnRefund?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  cartHoldMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  pendingHoldMinutes?: number;

  @IsOptional()
  @IsString()
  receiptHeader?: string;

  @IsOptional()
  @IsString()
  receiptFooter?: string;
}
