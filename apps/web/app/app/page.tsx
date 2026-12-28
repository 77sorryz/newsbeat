import type { Metadata } from "next";
import NewsDesk from "@/components/news-desk";
export const metadata: Metadata = {
  title: "News desk",
  alternates: { canonical: "/app" },
  description:
    "Research developing company news with TypeSafe AI evidence and measured stock market context.",
};
export default function AppPage() {
  return (
    <main id="main" className="desk-main shell">
      <NewsDesk />
    </main>
  );
}
