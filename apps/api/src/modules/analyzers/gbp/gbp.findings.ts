import { FindingDto } from '@restaurant-grader/shared';
import { GooglePlaceDetail } from '../../clients/google-places.types';

function hasOpeningHours(place: GooglePlaceDetail): boolean {
  return !!(
    place.regularOpeningHours?.periods && place.regularOpeningHours.periods.length > 0
  );
}

export function checkNoPhotos(place: GooglePlaceDetail): FindingDto | null {
  if (!place.photos || place.photos.length === 0) {
    return {
      severity: 'critical',
      category: 'gbp',
      code: 'GBP_NO_PHOTOS',
      title: 'No photos on Google Business Profile',
      recommendation:
        'Add at least 10 high-quality photos of your restaurant, food, interior, and exterior. Profiles with photos receive 42% more requests for directions.',
    };
  }
  return null;
}

export function checkFewPhotos(place: GooglePlaceDetail): FindingDto | null {
  if (place.photos && place.photos.length > 0 && place.photos.length < 10) {
    return {
      severity: 'warning',
      category: 'gbp',
      code: 'GBP_FEW_PHOTOS',
      title: `Only ${place.photos.length} photo${place.photos.length === 1 ? '' : 's'} on Google Business Profile`,
      recommendation:
        'Add more photos to reach at least 10. Include food, interior, exterior, and staff photos to attract more customers.',
    };
  }
  return null;
}

export function checkNoHours(place: GooglePlaceDetail): FindingDto | null {
  if (!hasOpeningHours(place)) {
    return {
      severity: 'critical',
      category: 'gbp',
      code: 'GBP_NO_HOURS',
      title: 'Opening hours not set on Google Business Profile',
      recommendation:
        "Add your business hours to Google Business Profile. Customers can't plan a visit without knowing when you're open, and Google may mark your business as 'hours not provided'.",
    };
  }
  return null;
}

export function checkNoWebsite(place: GooglePlaceDetail): FindingDto | null {
  if (!place.websiteUri) {
    return {
      severity: 'critical',
      category: 'gbp',
      code: 'GBP_NO_WEBSITE',
      title: 'No website linked on Google Business Profile',
      recommendation:
        'Add your website URL to your Google Business Profile. Restaurants with websites get significantly more customer engagement and appear more credible.',
    };
  }
  return null;
}

export function checkNoPhone(place: GooglePlaceDetail): FindingDto | null {
  if (!place.nationalPhoneNumber) {
    return {
      severity: 'warning',
      category: 'gbp',
      code: 'GBP_NO_PHONE',
      title: 'No phone number on Google Business Profile',
      recommendation:
        'Add a phone number to your Google Business Profile. Many customers prefer to call ahead to check availability or make reservations.',
    };
  }
  return null;
}

export function checkNoDescription(place: GooglePlaceDetail): FindingDto | null {
  if (!place.editorialSummary?.text) {
    return {
      severity: 'info',
      category: 'gbp',
      code: 'GBP_NO_DESCRIPTION',
      title: 'No description on Google Business Profile',
      recommendation:
        'Add a compelling description to your Google Business Profile highlighting your cuisine, ambiance, and what makes your restaurant unique.',
    };
  }
  return null;
}

export function checkAttributesIncomplete(place: GooglePlaceDetail): FindingDto | null {
  const missing =
    place.dineIn === undefined || place.delivery === undefined || place.takeout === undefined;
  if (missing) {
    return {
      severity: 'info',
      category: 'gbp',
      code: 'GBP_ATTRIBUTES_INCOMPLETE',
      title: 'Service attributes not fully set on Google Business Profile',
      recommendation:
        'Set your dine-in, delivery, and takeout options in Google Business Profile. These appear in search results and help customers choose where to order.',
    };
  }
  return null;
}

export function runAllGbpRules(place: GooglePlaceDetail): FindingDto[] {
  const findings: FindingDto[] = [];

  const noPhotos = checkNoPhotos(place);
  if (noPhotos) {
    findings.push(noPhotos);
  } else {
    const fewPhotos = checkFewPhotos(place);
    if (fewPhotos) findings.push(fewPhotos);
  }

  const finding = checkNoHours(place);
  if (finding) findings.push(finding);

  const noWebsite = checkNoWebsite(place);
  if (noWebsite) findings.push(noWebsite);

  const noPhone = checkNoPhone(place);
  if (noPhone) findings.push(noPhone);

  const noDesc = checkNoDescription(place);
  if (noDesc) findings.push(noDesc);

  const attrs = checkAttributesIncomplete(place);
  if (attrs) findings.push(attrs);

  return findings;
}
