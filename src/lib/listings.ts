// Shared listing vocabulary for the marketplace, the admin panel, the API and emails.

export const PLATFORMS = [
  { id: "facebook", name: "Facebook" },
  { id: "instagram", name: "Instagram" },
  { id: "tiktok", name: "TikTok" },
  { id: "youtube", name: "YouTube" },
  { id: "twitter", name: "X (Twitter)" },
  { id: "linkedin", name: "LinkedIn" },
  { id: "whatsapp", name: "WhatsApp" },
] as const;

export type PlatformId = (typeof PLATFORMS)[number]["id"];

export const ACCOUNT_TYPES = [
  { id: "personal", name: "Personal" },
  { id: "business", name: "Business" },
  { id: "creator", name: "Creator" },
  { id: "brand", name: "Brand" },
] as const;

export const COUNTRIES = [
  { id: "ng", name: "Nigeria", flag: "🇳🇬" },
  { id: "us", name: "United States", flag: "🇺🇸" },
  { id: "uk", name: "United Kingdom", flag: "🇬🇧" },
  { id: "ca", name: "Canada", flag: "🇨🇦" },
  { id: "au", name: "Australia", flag: "🇦🇺" },
  { id: "de", name: "Germany", flag: "🇩🇪" },
  { id: "fr", name: "France", flag: "🇫🇷" },
] as const;

export const LISTING_STATUSES = ["pending", "available", "reserved", "sold", "removed"] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const platformName = (id?: string | null) => PLATFORMS.find((p) => p.id === id)?.name ?? (id || "Account");
export const accountTypeName = (id?: string | null) => ACCOUNT_TYPES.find((t) => t.id === id)?.name ?? null;
export const country = (id?: string | null) => COUNTRIES.find((c) => c.id === id) ?? null;

export const formatNaira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const compactNumber = (n?: number | null) =>
  new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n || 0);
