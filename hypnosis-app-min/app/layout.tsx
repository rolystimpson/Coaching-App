export const metadata = { title: "Rollo Hypnosis", description: "Local-first hypnosis library" };
import "./globals.css";
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
