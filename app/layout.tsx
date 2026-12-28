import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Caveat,
  DM_Sans,
  Hind,
  Hind_Guntur,
  Hind_Madurai,
  Hind_Siliguri,
  Hind_Vadodara,
  Lora,
  Noto_Sans_Gurmukhi,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Oriya,
} from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["opsz"] });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"] });
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], weight: "700" });
const hind = Hind({
  variable: "--font-hind",
  subsets: ["devanagari"],
  weight: ["500", "700"],
  preload: false,
});
const hindGuntur = Hind_Guntur({
  variable: "--font-hind-guntur",
  subsets: ["telugu"],
  weight: ["500", "700"],
  preload: false,
});

// A browser only downloads the script it has to show.
const tamil = Hind_Madurai({ variable: "--font-tamil", subsets: ["tamil"], weight: ["500", "700"], preload: false });
const bengali = Hind_Siliguri({
  variable: "--font-bengali",
  subsets: ["bengali"],
  weight: ["500", "700"],
  preload: false,
});
const gujarati = Hind_Vadodara({
  variable: "--font-gujarati",
  subsets: ["gujarati"],
  weight: ["500", "700"],
  preload: false,
});
const gurmukhi = Noto_Sans_Gurmukhi({
  variable: "--font-gurmukhi",
  subsets: ["gurmukhi"],
  weight: ["500", "700"],
  preload: false,
});
const kannada = Noto_Sans_Kannada({
  variable: "--font-kannada",
  subsets: ["kannada"],
  weight: ["500", "700"],
  preload: false,
});
const malayalam = Noto_Sans_Malayalam({
  variable: "--font-malayalam",
  subsets: ["malayalam"],
  weight: ["500", "700"],
  preload: false,
});
const odia = Noto_Sans_Oriya({ variable: "--font-odia", subsets: ["oriya"], weight: ["500", "700"], preload: false });

const indic = [hind, hindGuntur, tamil, bengali, gujarati, gurmukhi, kannada, malayalam, odia];
const fonts = [dmSans, bricolage, lora, caveat, ...indic];

export const metadata: Metadata = {
  metadataBase: new URL("https://tryvoiceshelf.vercel.app"),
  title: { default: "Voiceshelf: press play on any book", template: "%s | Voiceshelf" },
  description: "Give every character a voice. Listen in your language, and pause to ask questions without spoilers.",
};

export const viewport: Viewport = { themeColor: "#fffcf5" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${fonts.map((font) => font.variable).join(" ")} antialiased`}
    >
      {/* Browser extensions add classes to body before React loads. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
