import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["300", "400", "500"] });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "PolicyPulse — Where policy meets the market",
  description: "Track legislation, executive orders and agency rules, and see which public companies are exposed, and why.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable} scroll-smooth`}>
      <body className="min-h-screen overflow-x-hidden bg-cream font-sans text-ink antialiased">
        <ClerkProvider
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/app"
          signUpFallbackRedirectUrl="/app"
          appearance={{
            variables: {
              colorPrimary: "#2C1A0E",
              colorForeground: "#2C1A0E",
              colorMutedForeground: "#6b5a4d",
              colorBackground: "#FAF7F2",
              colorInput: "#FAF7F2",
              colorDanger: "#B04A36",
              colorSuccess: "#4E7A55",
              fontFamily: "var(--font-inter), system-ui, sans-serif",
              borderRadius: "0",
            },
            elements: {
              cardBox: "shadow-none border border-ink/10",
              headerTitle: "font-serif text-2xl font-medium",
              formButtonPrimary: "tracking-wide",
              footer: "bg-sand/40",
            },
          }}
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
