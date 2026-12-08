import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';
import { MAX_FEATURED } from '../../stores/store-config';

/** The seller's featured products, in the order they are shown; an empty list takes them all off. */
export class SetFeaturedDto {
  @IsArray()
  @ArrayMaxSize(MAX_FEATURED)
  @IsUUID('all', { each: true })
  productIds: string[];
}
