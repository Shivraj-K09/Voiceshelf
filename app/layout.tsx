import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import {
  Hind,
  Hind_Guntur,
  Hind_Madurai,
  Hind_Siliguri,
  Hind_Vadodara,
  Inter,
  Inter_Tight,
  Newsreader,
  Noto_Sans_Gurmukhi,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Oriya,
} from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const tight = Inter_Tight({ variable: "--font-tight", subsets: ["latin"] });
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"] });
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
const fonts = [inter, tight, newsreader, ...indic];

export const metadata: Metadata = {
  metadataBase: new URL("https://tryvoiceshelf.vercel.app"),
  title: { default: "Voiceshelf: every book has a cast", template: "%s | Voiceshelf" },
  description: "Give every character a voice. Listen in your language, and pause to ask questions without spoilers.",
};

export const viewport: Viewport = { themeColor: "#8fa6ee" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${fonts.map((font) => font.variable).join(" ")} antialiased`}
    >
      {/* Browser extensions add classes to body before React loads. */}
      <body suppressHydrationWarning>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
