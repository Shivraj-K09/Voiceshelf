import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Caveat, DM_Sans, Hind, Hind_Guntur, Lora } from "next/font/google";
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

const fonts = [dmSans, bricolage, lora, caveat, hind, hindGuntur];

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
