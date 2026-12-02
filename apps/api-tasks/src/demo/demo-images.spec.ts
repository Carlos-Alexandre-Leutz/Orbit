import { MAX_IMAGE_BYTES, detectImageType } from '../images/image-type';
import {
  BANNER_COLORS,
  CATEGORY_COLORS,
  STORE_COLOR,
  bannerImage,
  logoImage,
  productImage,
} from './demo-images';

describe('demo images', () => {
  const pictures = {
    logo: logoImage(STORE_COLOR),
    banner: bannerImage(...BANNER_COLORS),
    ...Object.fromEntries(
      Object.entries(CATEGORY_COLORS).map(([name, [top, bottom]]) => [
        name,
        productImage(top, bottom),
      ]),
    ),
  };

  it.each(Object.entries(pictures))(
    'draws %s as a PNG the store accepts',
    (_name, data) => {
      expect(detectImageType(data)).toBe('image/png');
      expect(data.length).toBeGreaterThan(0);
      expect(data.length).toBeLessThan(MAX_IMAGE_BYTES);
    },
  );

  it('writes the size of the picture in its header', () => {
    expect(pictures.banner.readUInt32BE(16)).toBe(1600);
    expect(pictures.banner.readUInt32BE(20)).toBe(420);
  });
});
