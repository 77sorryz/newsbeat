import type { Metadata } from "next";
import NewsDesk from "@/components/news-desk";
import "../home.css";
import "./research.css";

export const metadata: Metadata = {
  title: "Company research",
  alternates: { canonical: "/app" },
  description:
    "Research developing company news with TypeSafe AI evidence and measured stock market context.",
};
export default function AppPage() {
  return (
    <main id="main" tabIndex={-1} className="desk-main shell wire">
      <NewsDesk />
    </main>
  );
}
