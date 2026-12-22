import type { Metadata } from "next";
import Link from "next/link";
import { H2, LegalPage, List } from "@/components/LegalPage";
import { SUPPORT_EMAIL } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Privacy Policy · Vouch",
  description: "What Vouch collects, why, who can see it, and how to access or delete your data.",
};

const mail = (
  <a className="font-bold text-brand-dark" href={`mailto:${SUPPORT_EMAIL}`}>
    {SUPPORT_EMAIL}
  </a>
);

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 22, 2026">
      <p>
        Vouch (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is a free website that helps people find rooms, bedspaces and
        apartments in Calamba, Laguna, and helps landlords list them. This policy explains what personal information we
        collect, why, who can see it, and the rights you have under the Philippine Data Privacy Act of 2012 (Republic Act
        No. 10173).
      </p>
      <p>Questions or requests about your data: {mail}.</p>

      <H2 id="collect">1. What we collect</H2>
      <p>
        <strong>Everyone who signs in:</strong>
      </p>
      <List>
        <li>Your email address, used to sign you in with a one-time code or link.</li>
        <li>
          If you choose &ldquo;Continue with Google&rdquo; or &ldquo;Continue with Facebook&rdquo;: the name, email
          address and profile picture that provider shares with us. We do not get your password or your contacts.
        </li>
      </List>
      <p>
        <strong>Landlords</strong>, when posting a listing:
      </p>
      <List>
        <li>The listing details: location pin, barangay, type, number of beds or units, prices, house rules and photos.</li>
        <li>Your mobile number and, if you add it, your Messenger username.</li>
        <li>How many tenants viewed your contact details, which is shown only to you.</li>
      </List>
      <p>
        <strong>Tenants:</strong>
      </p>
      <List>
        <li>
          A record each time you reveal a landlord&apos;s contact details (which listing and when). This limits each
          account to 20 new listings a day to prevent scraping, and lets the landlord see a view count. Landlords do not
          see who you are.
        </li>
        <li>Reports you submit about a listing: the reason and any details you type.</li>
        <li>
          Your search choices (destination, budget, listing type, traffic level). These stay in your browser and in the
          page address. They are not saved to your account.
        </li>
      </List>
      <p>
        <strong>Automatically:</strong> a sign-in cookie that keeps you signed in, and standard server logs (such as IP
        address and browser type) kept by our hosting providers for security and troubleshooting. We do not use
        advertising cookies or sell your data.
      </p>

      <H2 id="why">2. Why we use it</H2>
      <List>
        <li>To run the service: sign you in, show listings, and connect tenants with landlords.</li>
        <li>To keep people safe: prevent scraping of phone numbers, review reported listings and stop scams.</li>
        <li>To contact you about your account or listings, for example a sign-in code or a question about a report.</li>
      </List>
      <p>
        We process your information because you asked us to provide the service, with your consent (for example when
        you publish your contact details on a listing), and for our legitimate interest in keeping Vouch safe.
      </p>

      <H2 id="who">3. Who can see your information</H2>
      <List>
        <li>
          <strong>Public:</strong> listing details and photos, including the barangay and the pin you placed on the map.
          We never ask for a street address. If you don&apos;t want to show the exact building, place the pin nearby.
        </li>
        <li>
          <strong>Signed-in tenants:</strong> a landlord&apos;s mobile number and Messenger username, one listing at a
          time, after they verify their email and tap &ldquo;Show contact&rdquo;.
        </li>
        <li>
          <strong>Service providers</strong> who process data for us: Supabase (database, sign-in and photo storage),
          Google (sends our sign-in emails), our web host, and OpenStreetMap (map tiles, which receive your IP address
          when the map loads). If you use Google or Facebook sign-in, that provider also knows you signed in to Vouch.
        </li>
        <li>
          <strong>Authorities</strong>, only when the law requires it, or to protect someone from fraud or harm.
        </li>
      </List>
      <p>
        Some of these providers store data on servers outside the Philippines. We use providers that protect data with
        encryption in transit and access controls.
      </p>

      <H2 id="keep">4. How long we keep it</H2>
      <List>
        <li>Listings, photos and landlord contact details: until you delete the listing or your account.</li>
        <li>Contact-view records and reports: while the listing exists. They are deleted with it.</li>
        <li>
          Listings under review because of reports are kept until the review ends, even if the landlord asks to delete
          them, so we can investigate possible scams.
        </li>
        <li>Your account (email address): until you ask us to delete it.</li>
      </List>

      <H2 id="rights">5. Your rights</H2>
      <p>Under the Data Privacy Act you have the right to:</p>
      <List>
        <li>be informed about how your data is used (this page);</li>
        <li>access the personal data we hold about you;</li>
        <li>correct inaccurate data (landlords can edit listings and contact details in My Rooms);</li>
        <li>object to processing, or withdraw consent;</li>
        <li>have your data erased or blocked;</li>
        <li>get a copy of your data in a common format (data portability);</li>
        <li>
          complain to the National Privacy Commission (
          <a className="font-bold text-brand-dark" href="https://privacy.gov.ph" rel="noreferrer" target="_blank">
            privacy.gov.ph
          </a>
          ) if you believe your rights were violated.
        </li>
      </List>
      <p>To use any of these rights, email {mail} from the address on your account. We reply within 15 days.</p>

      <H2 id="delete">6. Deleting your data</H2>
      <List>
        <li>
          <strong>A listing:</strong> open <Link className="font-bold text-brand-dark" href="/landlord/rooms">My Rooms</Link>,
          tap Edit, then Delete listing. Its photos, contact details and view counts are deleted with it.
        </li>
        <li>
          <strong>Your whole account</strong>, including data from Google or Facebook sign-in: email {mail} with the
          subject &ldquo;Delete my account&rdquo; from the address you signed in with. We delete your account and all
          your listings within 15 days and confirm by email.
        </li>
      </List>

      <H2 id="security">7. Security</H2>
      <p>
        Data is encrypted in transit (HTTPS). Database rules allow only the owner of a listing to change it, and keep
        phone numbers out of public search results. No system is perfectly secure. If we learn of a breach that affects
        you, we will notify you and the National Privacy Commission as the law requires.
      </p>

      <H2 id="children">8. Age</H2>
      <p>Vouch is for people 18 and older. We do not knowingly collect data from anyone younger.</p>

      <H2 id="changes">9. Changes</H2>
      <p>
        If we change this policy, we will update the date at the top. If the change is significant, we will also notify
        you by email or on the site.
      </p>

      <H2 id="contact">10. Contact</H2>
      <p>Vouch, Calamba, Laguna, Philippines. Data protection contact: {mail}.</p>
    </LegalPage>
  );
}
