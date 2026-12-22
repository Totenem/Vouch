import type { Metadata } from "next";
import Link from "next/link";
import { H2, LegalPage, List } from "@/components/LegalPage";
import { SUPPORT_EMAIL } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Terms of Use · Vouch",
  description: "The rules for using Vouch to find or list rooms in Calamba.",
};

const mail = (
  <a className="font-bold text-brand-dark" href={`mailto:${SUPPORT_EMAIL}`}>
    {SUPPORT_EMAIL}
  </a>
);

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="December 22, 2026">
      <p>
        These terms apply when you use Vouch to look for a place to rent or to list one. By using Vouch you agree to
        them. If you don&apos;t agree, please don&apos;t use the service.
      </p>

      <H2 id="what">1. What Vouch is, and isn&apos;t</H2>
      <List>
        <li>Vouch is a free listing site that connects tenants and landlords in Calamba, Laguna.</li>
        <li>
          <strong>Vouch is not a party to any rental agreement.</strong> We do not own, inspect or manage any property,
          and we do not act as a broker or agent.
        </li>
        <li>
          <strong>Vouch never handles money.</strong> We do not collect rent, deposits or reservation fees, and we never
          ask you to pay through anyone on our behalf.
        </li>
        <li>
          The &ldquo;Verified&rdquo; badge means the landlord verified their email address. It does not mean we checked
          their identity, ownership or the property.
        </li>
        <li>
          Commute zones and travel times are estimates from typical road speeds. They are not guarantees. Check the
          route yourself.
        </li>
      </List>

      <H2 id="who">2. Who can use Vouch</H2>
      <p>
        You must be 18 or older and able to enter a contract. You are responsible for activity on your account, so keep
        access to your email and sign-in accounts secure.
      </p>

      <H2 id="tenants">3. For tenants</H2>
      <List>
        <li>Visit the place and meet the landlord before you pay anything or sign anything.</li>
        <li>
          <strong>Never pay a reservation fee or deposit to &ldquo;hold&rdquo; a room you haven&apos;t seen.</strong>{" "}
          Report any listing that asks you to.
        </li>
        <li>Use landlords&apos; contact details only to ask about their listing, never for spam or anything else.</li>
      </List>

      <H2 id="landlords">4. For landlords</H2>
      <p>When you post a listing, you confirm that:</p>
      <List>
        <li>you own the property or are authorized to rent it out;</li>
        <li>
          the price, availability, rules, location and photos are accurate, and the photos are of that place and yours
          to use;
        </li>
        <li>you will keep your listing current, and hide or delete it when it is no longer available;</li>
        <li>you will follow applicable laws, including rental, consumer protection and data privacy laws;</li>
        <li>you will not ask tenants for payment before they have viewed the place.</li>
      </List>
      <p>
        You keep ownership of your photos and text. You give Vouch a non-exclusive, royalty-free license to display,
        resize and share them for running and promoting the service, until you delete the listing.
      </p>

      <H2 id="not-allowed">5. Not allowed</H2>
      <List>
        <li>Fake, misleading or duplicate listings, or listings for places that aren&apos;t available.</li>
        <li>Scams, phishing, or asking for payment for a place someone hasn&apos;t seen.</li>
        <li>Harassment, threats, or hateful content.</li>
        <li>Collecting other users&apos; contact details in bulk (scraping), or getting around the daily contact limit.</li>
        <li>Interfering with the site&apos;s security or normal operation.</li>
        <li>Using Vouch for anything illegal.</li>
      </List>

      <H2 id="reports">6. Reports and removal</H2>
      <p>
        Anyone signed in can report a listing. A listing reported by three different people is hidden automatically
        while we review it, and it can&apos;t be deleted during the review. We may edit, hide or remove listings, or
        suspend accounts, that break these terms or put people at risk. We may also keep information about them to
        prevent fraud. To dispute a decision, email {mail}.
      </p>

      <H2 id="liability">7. No warranty and limits on liability</H2>
      <p>
        Vouch is provided &ldquo;as is&rdquo;. Listings are written by landlords, not by us. We do our best to remove
        scams quickly, but we can&apos;t guarantee that every listing is accurate, available or legitimate, or that the
        site is always online. To the extent the law allows, Vouch is not liable for losses arising from rental
        arrangements between users, from listings posted by others, or from relying on commute estimates. Nothing in
        these terms limits rights you have under Philippine law that cannot be waived.
      </p>

      <H2 id="privacy">8. Privacy</H2>
      <p>
        Our <Link className="font-bold text-brand-dark" href="/privacy">Privacy Policy</Link> explains how we handle your
        personal information.
      </p>

      <H2 id="changes">9. Changes and ending</H2>
      <p>
        We may update these terms, and will change the date above when we do. If the change is significant, we will
        tell you by email or on the site. You can stop using Vouch at any time and ask us to delete your account.
      </p>

      <H2 id="law">10. Governing law</H2>
      <p>
        These terms are governed by the laws of the Republic of the Philippines. Disputes go to the courts of Calamba
        City, Laguna, unless the law gives you the right to another venue.
      </p>

      <H2 id="contact">11. Contact</H2>
      <p>Questions about these terms: {mail}.</p>
    </LegalPage>
  );
}
