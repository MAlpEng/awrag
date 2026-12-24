export interface GeolocationResponse {
  country_code: string;
  country_name: string;
  error?: string;
}

export interface GeolocationService {
  detectCountry(): Promise<GeolocationResponse>;
}

class IpapiGeolocationService implements GeolocationService {
  private readonly apiUrl = 'https://ipapi.co/json/';

  async detectCountry(): Promise<GeolocationResponse> {
    try {
      const response = await fetch(this.apiUrl);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.error) {
        throw new Error(data.reason || 'Geolocation API error');
      }

      return {
        country_code: data.country_code || 'UNKNOWN',
        country_name: data.country_name || 'Unknown'
      };
    } catch (error) {
      console.error('Geolocation detection failed:', error);

      // Return default response on error to avoid blocking all users
      return {
        country_code: 'UNKNOWN',
        country_name: 'Unknown',
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}

// Export singleton instance
export const geolocationService: GeolocationService = new IpapiGeolocationService();

// Helper function to check if country is blocked
export const isCountryBlocked = (countryCode: string): boolean => {
  const blockedCountries = (process.env.NEXT_PUBLIC_BLOCKED_COUNTRIES || '')
    .split(',')
    .map(code => code.trim().toUpperCase())
    .filter(Boolean);

  return blockedCountries.includes(countryCode.toUpperCase());
};

// Server-side helper for middleware
export const isCountryBlockedServer = (countryCode: string, blockedCountriesEnv?: string): boolean => {
  const blockedCountries = (blockedCountriesEnv || process.env.NEXT_PUBLIC_BLOCKED_COUNTRIES || '')
    .split(',')
    .map(code => code.trim().toUpperCase())
    .filter(Boolean);

  return blockedCountries.includes(countryCode.toUpperCase());
};