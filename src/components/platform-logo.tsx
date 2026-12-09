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
    case "plentyoffish":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#0A3D91]`}>
          <svg width={s.icon} height={s.icon} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path fillRule="evenodd" d="M3.5 12C6.5 8.2 10.5 6.5 14 6.5c2.6 0 4.8 1.2 6.8 3l3.2-2.2v9.4l-3.2-2.2c-2 1.8-4.2 3-6.8 3-3.5 0-7.5-1.7-10.5-5.5zM16.8 10.6a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6z" />
          </svg>
        </span>
      );
    case "grindr":
      return (
        <span role="img" aria-label={label} className={`${base} !text-[#111111] bg-[#FFCF00]`}>
          <svg width={s.icon} height={s.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M13 13.282c0 .492.784 1.718 2.102 1.718S18 14.034 18 12.938c0-.817-.932-.938-1.409-.938c-.228 0-3.591.111-3.591 1.282" />
            <path d="M12 21c-2.984 0-6.471-2.721-6.63-2.982C3.24 14.528 3 4.315 3 4.315L4.446 3c2.499.39 5.023.617 7.554.68A59 59 0 0 0 19.554 3L21 4.315s-.24 10.213-2.37 13.704C18.47 18.279 14.984 21 12 21" />
            <path d="M11 13.282C11 13.774 10.216 15 8.898 15S6 14.034 6 12.938c0-.817.932-.938 1.409-.938c.228 0 3.591.111 3.591 1.282" />
          </svg>
        </span>
      );
    case "tinder":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[linear-gradient(135deg,#FD267A_0%,#FF6036_100%)]`}>
          {svg(<path d="M9.317 9.451c.045.073.123.12.212.12.06 0 .116-.021.158-.057l.015-.012c.39-.325.741-.66 1.071-1.017 3.209-3.483 1.335-7.759 1.32-7.799-.09-.21-.03-.459.15-.594.195-.135.435-.12.615.033 10.875 10.114 7.995 17.818 7.785 18.337-.87 3.141-4.335 5.414-8.444 5.53-.138.008-.242.008-.363.008-4.852 0-8.977-2.989-8.977-6.807v-.06c0-5.297 4.795-10.522 5.009-10.744.136-.149.345-.195.525-.105.18.076.297.255.291.451-.043 1.036.167 1.935.631 2.7v.015l.002.001z" />)}
        </span>
      );
    case "bumble":
      return (
        <span role="img" aria-label={label} className={`${base} !text-[#111111] bg-[#FFDD00]`}>
          <svg width={s.icon} height={s.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M7 12h10M9 8h6m-5 8h4m2.268-13H7.732a1.46 1.46 0 0 0-1.268.748l-4.268 7.509a1.51 1.51 0 0 0 0 1.486l4.268 7.509c.26.462.744.747 1.268.748h8.536a1.46 1.46 0 0 0 1.268-.748l4.268-7.509a1.51 1.51 0 0 0 0-1.486l-4.268-7.509A1.46 1.46 0 0 0 16.268 3" />
          </svg>
        </span>
      );
    case "badoo":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#21A4DE]`}>
          {svg(<path d="M17.68 2.809c3.392 0 6.32 2.788 6.32 6.228 0 6.71-6.6 12.158-12 12.158S0 15.748 0 9.037c0-3.44 2.928-6.228 6.32-6.228 4.128 0 5.578 3.179 5.68 3.411a6.079 6.079 0 0 1 5.67-3.411zm1.078 6.488V9.11h-2.38v.186c0 2.352-1.97 4.276-4.378 4.276-2.417 0-4.369-1.924-4.369-4.276V9.11H5.233v.186c0 1.766.697 3.42 1.98 4.666a6.795 6.795 0 0 0 4.778 1.933 6.797 6.797 0 0 0 4.777-1.933 6.488 6.488 0 0 0 1.98-4.666Z" />)}
        </span>
      );
    case "meetme":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[#0E0E10] ring-white/10`}>
          <svg width={s.icon} height={s.icon} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M24 3.5C12.126 3.5 2.5 13.126 2.5 25c0 4.2 1.223 8.107 3.306 11.418l-1.663 8.36l9.142-1.157A21.4 21.4 0 0 0 24 46.5c11.874 0 21.5-9.626 21.5-21.5S35.874 3.5 24 3.5" />
            <path d="M12.098 29.843c9.802 5.6 18.048 4.784 25.827-4.843" />
            <circle cx="16.882" cy="19.944" r="2.528" />
            <circle cx="28.356" cy="17.726" r="2.528" />
          </svg>
        </span>
      );
    case "taimi":
      return (
        <span role="img" aria-label={label} className={`${base} bg-[linear-gradient(135deg,#7B2FF7_0%,#F72FB3_100%)]`}>
          <svg width={s.icon} height={s.icon} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M38.5 5.5h-29a4 4 0 0 0-4 4v29a4 4 0 0 0 4 4h29a4 4 0 0 0 4-4v-29a4 4 0 0 0-4-4m-29 14.517h5.63m-2.762 8.498v-8.498" />
            <path d="M19.804 26.39a2.13 2.13 0 0 1-2.124 2.125a2.13 2.13 0 0 1-2.125-2.125v-1.38a2.13 2.13 0 0 1 2.124-2.125a2.13 2.13 0 0 1 2.125 2.124m0 3.506v-5.63" />
            <circle cx="22.991" cy="20.335" r=".75" fill="currentColor" stroke="none" />
            <path d="M22.991 22.885v5.63" />
            <circle cx="37.65" cy="20.335" r=".75" fill="currentColor" stroke="none" />
            <path d="M37.65 22.885v5.63M26.178 25.01a2.13 2.13 0 0 1 2.124-2.125a2.13 2.13 0 0 1 2.125 2.124v3.4m-4.249-5.524v5.523m4.249-3.398a2.13 2.13 0 0 1 2.124-2.125a2.13 2.13 0 0 1 2.125 2.124v3.4" />
          </svg>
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
