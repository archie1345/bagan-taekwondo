import { describe, expect, it } from 'vitest';
import { compareCategoriesByWeightClass } from './category-order.js';

describe('compareCategoriesByWeightClass', () => {
  it('orders age divisions first, then Under weight classes from smallest to largest', () => {
    const categories = [
      'KYORUGI|AGE_DIVISION=SENIOR|WEIGHT_CLASS=-58',
      'KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=-41',
      'KYORUGI|AGE_DIVISION=PRA_CADET_B|WEIGHT_CLASS=-33',
      'KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29',
      'KYORUGI|AGE_DIVISION=JUNIOR|WEIGHT_CLASS=-48',
      'KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=-37',
      'KYORUGI|AGE_DIVISION=PRA_CADET_C|WEIGHT_CLASS=-33',
    ].map((categoryKey) => ({ categoryKey, gender: 'MALE' }));

    expect(categories.sort(compareCategoriesByWeightClass).map(({ categoryKey }) => categoryKey)).toEqual([
      'KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29',
      'KYORUGI|AGE_DIVISION=PRA_CADET_B|WEIGHT_CLASS=-33',
      'KYORUGI|AGE_DIVISION=PRA_CADET_C|WEIGHT_CLASS=-33',
      'KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=-37',
      'KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=-41',
      'KYORUGI|AGE_DIVISION=JUNIOR|WEIGHT_CLASS=-48',
      'KYORUGI|AGE_DIVISION=SENIOR|WEIGHT_CLASS=-58',
    ]);
  });

  it('orders age divisions first (Pra Cadet -> Cadet -> Junior -> Senior), then Female before Male within each age division, then weight classes ascending (Under before Over)', () => {
    const categories = [
      { categoryKey: 'KYORUGI|AGE_DIVISION=SENIOR|WEIGHT_CLASS=-58', gender: 'MALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29', gender: 'MALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=+59', gender: 'FEMALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=-59', gender: 'FEMALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=PRA_CADET_B|WEIGHT_CLASS=-33', gender: 'FEMALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-25', gender: 'MALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29', gender: 'FEMALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=-45', gender: 'MALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=JUNIOR|WEIGHT_CLASS=-48', gender: 'MALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=JUNIOR|WEIGHT_CLASS=-44', gender: 'FEMALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=SENIOR|WEIGHT_CLASS=-49', gender: 'FEMALE' },
    ];

    expect(
      categories
        .sort(compareCategoriesByWeightClass)
        .map(({ gender, categoryKey }) => `${gender}|${categoryKey}`),
    ).toEqual([
      'FEMALE|KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29',
      'MALE|KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-25',
      'MALE|KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29',
      'FEMALE|KYORUGI|AGE_DIVISION=PRA_CADET_B|WEIGHT_CLASS=-33',
      'FEMALE|KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=-59',
      'FEMALE|KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=+59',
      'MALE|KYORUGI|AGE_DIVISION=CADET|WEIGHT_CLASS=-45',
      'FEMALE|KYORUGI|AGE_DIVISION=JUNIOR|WEIGHT_CLASS=-44',
      'MALE|KYORUGI|AGE_DIVISION=JUNIOR|WEIGHT_CLASS=-48',
      'FEMALE|KYORUGI|AGE_DIVISION=SENIOR|WEIGHT_CLASS=-49',
      'MALE|KYORUGI|AGE_DIVISION=SENIOR|WEIGHT_CLASS=-58',
    ]);
  });

  it('orders Poomsae categories without WEIGHT_CLASS deterministically by age division, Female -> Male, and movement', () => {
    const categories = [
      { categoryKey: 'POOMSAE|AGE_DIVISION=CADET|MOVEMENT=Taegeuk 5', gender: 'MALE' },
      { categoryKey: 'POOMSAE|AGE_DIVISION=CADET|MOVEMENT=Taegeuk 6', gender: 'FEMALE' },
      { categoryKey: 'POOMSAE|AGE_DIVISION=CADET|MOVEMENT=Taegeuk 3', gender: 'FEMALE' },
      { categoryKey: 'POOMSAE|AGE_DIVISION=PRA_CADET_C|MOVEMENT=Taegeuk 1', gender: 'MALE' },
      { categoryKey: 'POOMSAE|AGE_DIVISION=PRA_CADET_C|MOVEMENT=Taegeuk 1', gender: 'FEMALE' },
    ];

    expect(
      categories
        .sort(compareCategoriesByWeightClass)
        .map(({ gender, categoryKey }) => `${gender}|${categoryKey}`),
    ).toEqual([
      'FEMALE|POOMSAE|AGE_DIVISION=PRA_CADET_C|MOVEMENT=Taegeuk 1',
      'MALE|POOMSAE|AGE_DIVISION=PRA_CADET_C|MOVEMENT=Taegeuk 1',
      'FEMALE|POOMSAE|AGE_DIVISION=CADET|MOVEMENT=Taegeuk 3',
      'FEMALE|POOMSAE|AGE_DIVISION=CADET|MOVEMENT=Taegeuk 6',
      'MALE|POOMSAE|AGE_DIVISION=CADET|MOVEMENT=Taegeuk 5',
    ]);
  });
});
