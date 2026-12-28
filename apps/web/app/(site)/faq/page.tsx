import { pageMetadata } from "@/lib/seo";
import { FAQ, FEATURES } from "@/components/site/content";
import {
  CardTray,
  FeatureCard,
  PageButton,
  PageFAQ,
  PageHero,
  PageSection,
  PublicPage,
  SectionHeading,
} from "@/components/site/public-page";

export const metadata = pageMetadata('/faq', 'Prediction Market FAQ | Newsbeat', 'Learn how Newsbeat checks Polymarket and Kalshi questions, handles screenshots, matches news and supports paper trading and AI agents.');

export default function Page() {
  return <PublicPage active="/faq" className="rb-faq-page">
    <PageHero
      eyebrow="FAQ & status"
      title={<>How to use<br /><span>Newsbeat.</span></>}
      description="Check what a market will settle on, which reports matter and where the evidence falls short."
      actions={<>
        <PageButton href="/app/analyze">Analyze a market</PageButton>
        <PageButton href="/docs" variant="secondary">Read the guide</PageButton>
      </>}
    />

    <PageSection id="faq" className="rb-faq-layout" aria-labelledby="faq-title">
      <SectionHeading
        eyebrow="FAQ"
        id="faq-title"
        title={<>Your questions,<br />answered.</>}
        description={<>
          Can’t find the answer?<br />
          <PageButton variant="text" href="mailto:contact@rarebird.network">contact@rarebird.network</PageButton><br />
          <PageButton variant="text" href="#status">See what’s available</PageButton>
        </>}
      />
      <PageFAQ items={FAQ.map(item => ({ question: item.q, answer: <p>{item.a}</p> }))} />
    </PageSection>

    <PageSection id="status" aria-labelledby="faq-status-title">
      <SectionHeading
        eyebrow="Status"
        id="faq-status-title"
        title="What can I do in Newsbeat?"
        description="Start with a market you follow or see what’s developing in the news."
        align="center"
      />
      <CardTray columns={4}>
        {FEATURES.map((item, index) => <FeatureCard key={item.title} eyebrow={String(index + 1).padStart(2, "0")} title={item.title} description={item.description} />)}
      </CardTray>
    </PageSection>
  </PublicPage>;
}
