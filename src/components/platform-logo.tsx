import { Mail, MessageCircle, Music2 } from "lucide-react";
import { platformName } from "@/lib/listings";

const SIZES = {
  xs: { box: "h-6 w-6 rounded-md", icon: 13, text: "text-xs" },
  sm: { box: "h-8 w-8 rounded-lg", icon: 15, text: "text-sm" },
  md: { box: "h-11 w-11 rounded-xl", icon: 20, text: "text-lg" },
  lg: { box: "h-14 w-14 rounded-2xl", icon: 26, text: "text-2xl" },
};

/** Brand-coloured tile for a social platform. Icons only — no emoji or text glyphs. */
export function PlatformLogo({ platform, size = "md", className = "" }: { platform?: string | null; size?: keyof typeof SIZES; className?: string }) {
  const s = SIZES[size];
  const base = `grid shrink-0 place-items-center text-white shadow-sm ring-1 ring-black/5 ${s.box} ${className}`;
  const label = platformName(platform);
  const svg = (children: React.ReactNode, viewBox = "0 0 24 24") => (
    <svg width={s.icon} height={s.icon} viewBox={viewBox} fill="currentColor" aria-hidden>
      {children}
    </svg>
  );

  switch (platform) {
    case "facebook":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#1877F2]`}>
          {svg(<path d="M13.6 21v-7.4h2.5l.4-2.9h-2.9V8.9c0-.8.2-1.4 1.4-1.4h1.6V4.9c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.1H8v2.9h2.5V21h3.1z" />)}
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
          {svg(<path d="M9 7.5v9l7.5-4.5z" />)}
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
          {svg(<path d="M17.8 3h3l-6.6 7.6L22 21h-6.1l-4.8-6.3L5.6 21h-3l7.1-8.1L2.2 3h6.2l4.3 5.7L17.8 3zm-1 16.2h1.7L7.3 4.7H5.5l11.3 14.5z" />)}
        </span>
      );
    case "linkedin":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#0A66C2]`}>
          {svg(<path d="M6.9 8.8H3.8V20h3.1V8.8zM5.4 3.6a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6zM20.2 13.6c0-3-1.6-5-4.4-5-1.4 0-2.4.7-2.8 1.5V8.8H10V20h3.1v-5.8c0-1.5.6-2.6 2-2.6s1.9 1.1 1.9 2.6V20h3.2v-6.4z" />)}
        </span>
      );
    case "reddit":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#FF4500]`}>
          {svg(
            <>
              <ellipse cx="12" cy="14.2" rx="7.6" ry="5.6" />
              <circle cx="19.4" cy="10.4" r="1.9" />
              <circle cx="4.6" cy="10.4" r="1.9" />
              <circle cx="17.6" cy="4.6" r="1.5" />
              <path d="M12 8.8l1.3-5.2 4.2 1" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="9.2" cy="13.4" r="1.25" fill="#FF4500" />
              <circle cx="14.8" cy="13.4" r="1.25" fill="#FF4500" />
              <path d="M9.3 16.6c1.6 1.1 3.8 1.1 5.4 0" fill="none" stroke="#FF4500" strokeWidth="1.1" strokeLinecap="round" />
            </>
          )}
        </span>
      );
    case "hotmail":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#0078D4]`}>
          <Mail size={s.icon} strokeWidth={2.2} />
        </span>
      );
    case "discord":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#5865F2]`}>
          {svg(<path d="M19.3 5.3A16.6 16.6 0 0015.2 4l-.5 1a15.4 15.4 0 00-5.4 0l-.5-1a16.6 16.6 0 00-4.1 1.3C2.1 9.2 1.4 13 1.8 16.8a16.8 16.8 0 005 2.6l1.1-1.7a10.8 10.8 0 01-1.7-.8l.4-.3a11.8 11.8 0 0010.8 0l.4.3c-.5.3-1.1.6-1.7.8l1.1 1.7a16.7 16.7 0 005-2.6c.5-4.4-.7-8.2-2.9-11.5zM8.7 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z" />)}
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
