import { MessageCircle, Music2 } from "lucide-react";
import { platformName } from "@/lib/listings";

const SIZES = {
  sm: { box: "h-8 w-8 rounded-lg", icon: 15, text: "text-sm" },
  md: { box: "h-11 w-11 rounded-xl", icon: 20, text: "text-lg" },
  lg: { box: "h-14 w-14 rounded-2xl", icon: 26, text: "text-2xl" },
};

/** Brand-coloured tile for a social platform. */
export function PlatformLogo({ platform, size = "md", className = "" }: { platform?: string | null; size?: keyof typeof SIZES; className?: string }) {
  const s = SIZES[size];
  const base = `grid shrink-0 place-items-center text-white shadow-sm ring-1 ring-black/5 ${s.box} ${className}`;
  const label = platformName(platform);

  switch (platform) {
    case "facebook":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#1877F2]`}>
          <span className={`font-black leading-none ${s.text}`} style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>f</span>
        </span>
      );
    case "instagram":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[linear-gradient(45deg,#feda75_0%,#fa7e1e_25%,#d62976_50%,#962fbf_75%,#4f5bd5_100%)]`}>
          <svg width={s.icon} height={s.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
            <rect x="3" y="3" width="18" height="18" rx="5.5" />
            <circle cx="12" cy="12" r="4.2" />
            <circle cx="17.3" cy="6.7" r="1.1" fill="currentColor" stroke="none" />
          </svg>
        </span>
      );
    case "youtube":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#FF0000]`}>
          <svg width={s.icon} height={s.icon} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M9 7.5v9l7.5-4.5z" />
          </svg>
        </span>
      );
    case "tiktok":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#010101]`}>
          <Music2 size={s.icon} strokeWidth={2.4} style={{ filter: "drop-shadow(-1.2px -1px 0 #25f4ee) drop-shadow(1.2px 1px 0 #fe2c55)" }} />
        </span>
      );
    case "twitter":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#0f1419]`}>
          <span className={`font-bold leading-none ${s.text}`}>𝕏</span>
        </span>
      );
    case "linkedin":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#0A66C2]`}>
          <span className={`font-extrabold leading-none tracking-tight ${s.text}`} style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>in</span>
        </span>
      );
    case "whatsapp":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#25D366]`}>
          <MessageCircle size={s.icon} strokeWidth={2.4} />
        </span>
      );
    default:
      return (
        <span role="img" aria-label={label} className={`${base} bg-slate-700`}>
          <span className={`font-bold ${s.text}`}>{label.charAt(0).toUpperCase()}</span>
        </span>
      );
  }
}
