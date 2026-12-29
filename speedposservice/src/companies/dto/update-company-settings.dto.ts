import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, IsUrl, Matches, Max, Min } from 'class-validator';

// #abc / #aabbcc / #aabbccdd, or rgb()/rgba() with 0-255 channel values and
// an optional alpha - the two formats the brief asked for, nothing more
// exotic (no named colors, no hsl()).
const COLOR_PATTERN =
  /^(#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\))$/;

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

  // Whether an upsold line produces a payable CommissionEntry at all - off
  // suits a solo owner-operator shop where the gain is just ordinary profit.
  @IsOptional()
  @IsBoolean()
  commissionOnUpsellEnabled?: boolean;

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

  // Company-wide kill switch, above the discount.override permission - off
  // collapses a policy's value..maxValue window to nothing for everyone.
  @IsOptional()
  @IsBoolean()
  discountOverrideEnabled?: boolean;

  @IsOptional()
  @IsString()
  receiptHeader?: string;

  @IsOptional()
  @IsString()
  receiptFooter?: string;

  // Branding - reused wherever the company's own look needs rendering
  // (receipts, notifications, a future portal theme).
  @IsOptional()
  @Matches(COLOR_PATTERN, { message: 'primaryColor must be a hex (#aabbcc) or rgb()/rgba() color' })
  primaryColor?: string;

  @IsOptional()
  @Matches(COLOR_PATTERN, { message: 'secondaryColor must be a hex (#aabbcc) or rgb()/rgba() color' })
  secondaryColor?: string;

  @IsOptional()
  @Matches(COLOR_PATTERN, { message: 'tertiaryColor must be a hex (#aabbcc) or rgb()/rgba() color' })
  tertiaryColor?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true }, { message: 'logoUrl must be a valid http(s) URL' })
  logoUrl?: string;
}
