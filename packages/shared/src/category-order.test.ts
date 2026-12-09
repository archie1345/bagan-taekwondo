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

  it('orders all male categories before female categories, preserving age and Under order within each gender', () => {
    const categories = [
      { categoryKey: 'KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29', gender: 'FEMALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=SENIOR|WEIGHT_CLASS=-58', gender: 'MALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=PRA_CADET_B|WEIGHT_CLASS=-33', gender: 'FEMALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-25', gender: 'MALE' },
      { categoryKey: 'KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29', gender: 'MALE' },
    ];

    expect(categories.sort(compareCategoriesByWeightClass).map(({ gender, categoryKey }) => `${gender}|${categoryKey}`)).toEqual([
      'MALE|KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-25',
      'MALE|KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29',
      'MALE|KYORUGI|AGE_DIVISION=SENIOR|WEIGHT_CLASS=-58',
      'FEMALE|KYORUGI|AGE_DIVISION=PRA_CADET_A|WEIGHT_CLASS=-29',
      'FEMALE|KYORUGI|AGE_DIVISION=PRA_CADET_B|WEIGHT_CLASS=-33',
    ]);
  });
});
