import {
  checkNoPhotos,
  checkFewPhotos,
  checkNoHours,
  checkNoWebsite,
  checkNoPhone,
  checkNoDescription,
  checkAttributesIncomplete,
  runAllGbpRules,
} from '../modules/analyzers/gbp/gbp.findings';
import { computeGbpScore } from '../modules/scoring/scoring.weights';
import type { GooglePlaceDetail } from '../modules/clients/google-places.types';

const complete = require('./fixtures/gbp/complete.json') as GooglePlaceDetail;
const noPhotos = require('./fixtures/gbp/no-photos.json') as GooglePlaceDetail;
const fewPhotos = require('./fixtures/gbp/few-photos.json') as GooglePlaceDetail;
const noWebsite = require('./fixtures/gbp/no-website.json') as GooglePlaceDetail;
const noHours = require('./fixtures/gbp/no-hours.json') as GooglePlaceDetail;
const minimum = require('./fixtures/gbp/minimum.json') as GooglePlaceDetail;

describe('GBP finding rules', () => {
  describe('checkNoPhotos', () => {
    it('returns GBP_NO_PHOTOS finding when photos absent', () => {
      const finding = checkNoPhotos(noPhotos);
      expect(finding).not.toBeNull();
      expect(finding?.code).toBe('GBP_NO_PHOTOS');
      expect(finding?.severity).toBe('critical');
    });

    it('returns GBP_NO_PHOTOS when photos array is empty', () => {
      const place = { ...complete, photos: [] };
      expect(checkNoPhotos(place)?.code).toBe('GBP_NO_PHOTOS');
    });

    it('returns null when photos present', () => {
      expect(checkNoPhotos(complete)).toBeNull();
    });

    it('returns null when place has photos', () => {
      expect(checkNoPhotos(fewPhotos)).toBeNull();
    });
  });

  describe('checkFewPhotos', () => {
    it('returns GBP_FEW_PHOTOS when photos < 10', () => {
      const finding = checkFewPhotos(fewPhotos);
      expect(finding).not.toBeNull();
      expect(finding?.code).toBe('GBP_FEW_PHOTOS');
      expect(finding?.severity).toBe('warning');
    });

    it('returns null when place has 10+ photos', () => {
      expect(checkFewPhotos(complete)).toBeNull();
    });

    it('returns null when no photos (GBP_NO_PHOTOS takes precedence)', () => {
      expect(checkFewPhotos(noPhotos)).toBeNull();
    });
  });

  describe('checkNoHours', () => {
    it('returns GBP_NO_HOURS when hours absent', () => {
      const finding = checkNoHours(noHours);
      expect(finding).not.toBeNull();
      expect(finding?.code).toBe('GBP_NO_HOURS');
      expect(finding?.severity).toBe('critical');
    });

    it('returns GBP_NO_HOURS when hours present but periods empty', () => {
      const place = { ...complete, regularOpeningHours: { periods: [] } };
      expect(checkNoHours(place)?.code).toBe('GBP_NO_HOURS');
    });

    it('returns null when hours present with periods', () => {
      expect(checkNoHours(complete)).toBeNull();
    });
  });

  describe('checkNoWebsite', () => {
    it('returns GBP_NO_WEBSITE when websiteUri absent', () => {
      const finding = checkNoWebsite(noWebsite);
      expect(finding).not.toBeNull();
      expect(finding?.code).toBe('GBP_NO_WEBSITE');
      expect(finding?.severity).toBe('critical');
    });

    it('returns null when websiteUri present', () => {
      expect(checkNoWebsite(complete)).toBeNull();
    });
  });

  describe('checkNoPhone', () => {
    it('returns GBP_NO_PHONE when phone absent', () => {
      const place = { ...complete, nationalPhoneNumber: undefined };
      const finding = checkNoPhone(place);
      expect(finding).not.toBeNull();
      expect(finding?.code).toBe('GBP_NO_PHONE');
      expect(finding?.severity).toBe('warning');
    });

    it('returns null when phone present', () => {
      expect(checkNoPhone(complete)).toBeNull();
    });
  });

  describe('checkNoDescription', () => {
    it('returns GBP_NO_DESCRIPTION when editorialSummary absent', () => {
      const place = { ...complete, editorialSummary: undefined };
      const finding = checkNoDescription(place);
      expect(finding).not.toBeNull();
      expect(finding?.code).toBe('GBP_NO_DESCRIPTION');
      expect(finding?.severity).toBe('info');
    });

    it('returns null when editorialSummary present', () => {
      expect(checkNoDescription(complete)).toBeNull();
    });
  });

  describe('checkAttributesIncomplete', () => {
    it('returns GBP_ATTRIBUTES_INCOMPLETE when dineIn missing', () => {
      const place = { ...complete, dineIn: undefined };
      const finding = checkAttributesIncomplete(place);
      expect(finding).not.toBeNull();
      expect(finding?.code).toBe('GBP_ATTRIBUTES_INCOMPLETE');
      expect(finding?.severity).toBe('info');
    });

    it('returns null when all attributes set', () => {
      expect(checkAttributesIncomplete(complete)).toBeNull();
    });
  });

  describe('GBP_NO_PHOTOS and GBP_FEW_PHOTOS mutual exclusion', () => {
    it('runAllGbpRules on no-photos returns GBP_NO_PHOTOS but not GBP_FEW_PHOTOS', () => {
      const findings = runAllGbpRules(noPhotos);
      const codes = findings.map((f) => f.code);
      expect(codes).toContain('GBP_NO_PHOTOS');
      expect(codes).not.toContain('GBP_FEW_PHOTOS');
    });
  });

  describe('runAllGbpRules on minimum.json', () => {
    it('fires all applicable findings', () => {
      const findings = runAllGbpRules(minimum);
      const codes = findings.map((f) => f.code);
      expect(codes).toContain('GBP_NO_PHOTOS');
      expect(codes).not.toContain('GBP_FEW_PHOTOS');
      expect(codes).toContain('GBP_NO_HOURS');
      expect(codes).toContain('GBP_NO_WEBSITE');
      expect(codes).toContain('GBP_NO_PHONE');
      expect(codes).toContain('GBP_NO_DESCRIPTION');
      expect(codes).toContain('GBP_ATTRIBUTES_INCOMPLETE');
    });
  });
});

describe('computeGbpScore', () => {
  it('returns 100 for no findings', () => {
    expect(computeGbpScore([])).toBe(100);
  });

  it('returns 10 for minimum restaurant (all 6 applicable findings)', () => {
    const findings = runAllGbpRules(minimum);
    const score = computeGbpScore(findings.map((f) => f.code));
    expect(score).toBe(10);
  });

  it('deducts 25 for GBP_NO_PHOTOS', () => {
    expect(computeGbpScore(['GBP_NO_PHOTOS'])).toBe(75);
  });

  it('deducts 25 for GBP_NO_HOURS', () => {
    expect(computeGbpScore(['GBP_NO_HOURS'])).toBe(75);
  });

  it('deducts 20 for GBP_NO_WEBSITE', () => {
    expect(computeGbpScore(['GBP_NO_WEBSITE'])).toBe(80);
  });

  it('never goes below 0 even when deductions exceed 100', () => {
    expect(
      computeGbpScore([
        'GBP_NO_PHOTOS',
        'GBP_FEW_PHOTOS',
        'GBP_NO_HOURS',
        'GBP_NO_WEBSITE',
        'GBP_NO_PHONE',
        'GBP_NO_DESCRIPTION',
        'GBP_ATTRIBUTES_INCOMPLETE',
        'UNKNOWN_CODE',
      ]),
    ).toBe(0);
  });

  it('returns 90 for few-photos restaurant (only warning)', () => {
    expect(computeGbpScore(['GBP_FEW_PHOTOS'])).toBe(90);
  });
});
