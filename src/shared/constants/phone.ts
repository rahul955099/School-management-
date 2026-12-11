/** Supported country codes for phone inputs. India (+91) is the default. */
export const COUNTRY_CODES = [
  { code: "+91", country: "India", flag: "🇮🇳", digits: 10 },
  { code: "+971", country: "UAE", flag: "🇦🇪", digits: 9 },
  { code: "+1", country: "USA / Canada", flag: "🇺🇸", digits: 10 },
  { code: "+44", country: "United Kingdom", flag: "🇬🇧", digits: 10 },
  { code: "+65", country: "Singapore", flag: "🇸🇬", digits: 8 },
] as const;
