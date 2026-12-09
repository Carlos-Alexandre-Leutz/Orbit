import { IsBoolean } from 'class-validator';

export class PreferencesDto {
  @IsBoolean()
  personalize: boolean;
}
