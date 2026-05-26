export interface LocalizedText {
  text: string;
  languageCode: string;
}

export interface PhotoReference {
  name: string;
  widthPx?: number;
  heightPx?: number;
}

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface OpeningHoursPeriodPoint {
  day: number;
  hour: number;
  minute: number;
}

export interface OpeningHoursPeriod {
  open: OpeningHoursPeriodPoint;
  close?: OpeningHoursPeriodPoint;
}

export interface OpeningHours {
  periods?: OpeningHoursPeriod[];
  weekdayDescriptions?: string[];
}

export interface GooglePlaceSearchResult {
  id: string;
  displayName?: LocalizedText;
  formattedAddress?: string;
  photos?: PhotoReference[];
  rating?: number;
  userRatingCount?: number;
}

export interface GooglePlaceDetail {
  id: string;
  displayName?: LocalizedText;
  formattedAddress?: string;
  location?: LatLng;
  regularOpeningHours?: OpeningHours;
  photos?: PhotoReference[];
  rating?: number;
  userRatingCount?: number;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  priceLevel?: string;
  editorialSummary?: LocalizedText;
  primaryType?: string;
  servesBreakfast?: boolean;
  servesLunch?: boolean;
  servesDinner?: boolean;
  reservable?: boolean;
  delivery?: boolean;
  takeout?: boolean;
  dineIn?: boolean;
  businessStatus?: string;
}

export class GooglePlacesRateLimitError extends Error {
  constructor(message = 'Google Places API rate limit exceeded') {
    super(message);
    this.name = 'GooglePlacesRateLimitError';
  }
}

export class GooglePlacesAuthError extends Error {
  constructor(message = 'Google Places API authentication failed') {
    super(message);
    this.name = 'GooglePlacesAuthError';
  }
}

export class GooglePlacesNotFoundError extends Error {
  constructor(message = 'Place not found') {
    super(message);
    this.name = 'GooglePlacesNotFoundError';
  }
}

export class GooglePlacesTransientError extends Error {
  constructor(message = 'Google Places API transient error') {
    super(message);
    this.name = 'GooglePlacesTransientError';
  }
}
