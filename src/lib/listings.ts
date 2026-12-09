// Shared listing vocabulary for the marketplace, the admin panel, the API and emails.

export const PLATFORMS = [
  { id: "facebook", name: "Facebook" },
  { id: "instagram", name: "Instagram" },
  { id: "tiktok", name: "TikTok" },
  { id: "youtube", name: "YouTube" },
  { id: "twitter", name: "X (Twitter)" },
  { id: "linkedin", name: "LinkedIn" },
  { id: "reddit", name: "Reddit" },
  { id: "hotmail", name: "Hotmail / Outlook" },
  { id: "discord", name: "Discord" },
  { id: "plentyoffish", name: "Plenty of Fish" },
  { id: "grindr", name: "Grindr" },
  { id: "tinder", name: "Tinder" },
  { id: "bumble", name: "Bumble" },
  { id: "badoo", name: "Badoo" },
  { id: "meetme", name: "MeetMe" },
  { id: "taimi", name: "Taimi" },
] as const;

export type PlatformId = (typeof PLATFORMS)[number]["id"];

export const ACCOUNT_TYPES = [
  { id: "personal", name: "Personal" },
  { id: "business", name: "Business" },
  { id: "creator", name: "Creator" },
  { id: "brand", name: "Brand" },
] as const;

export const COUNTRIES = [
  { id: "ng", name: "Nigeria" },
  { id: "us", name: "United States" },
  { id: "uk", name: "United Kingdom" },
  { id: "ca", name: "Canada" },
  { id: "au", name: "Australia" },
  { id: "de", name: "Germany" },
  { id: "fr", name: "France" },
] as const;

export const LISTING_STATUSES = ["pending", "available", "reserved", "sold", "removed"] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

// Older listings may still use platforms that are no longer offered for new listings.
const LEGACY_PLATFORM_NAMES: Record<string, string> = { whatsapp: "WhatsApp" };

export const platformName = (id?: string | null) =>
  PLATFORMS.find((p) => p.id === id)?.name ?? (id && LEGACY_PLATFORM_NAMES[id]) ?? (id || "Account");
export const accountTypeName = (id?: string | null) => ACCOUNT_TYPES.find((t) => t.id === id)?.name ?? null;
export const country = (id?: string | null) => COUNTRIES.find((c) => c.id === id) ?? null;

export const formatNaira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const compactNumber = (n?: number | null) =>
  new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n || 0);
