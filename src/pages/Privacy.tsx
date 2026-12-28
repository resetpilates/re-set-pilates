import { PageHead } from "../components/blocks";
import { siteConfig } from "../config/site";
import { useI18n } from "../lib/i18n";
import { useSeo } from "../lib/seo";

/** Factual interim notice. Do not label this as an approved policy until the owner provides one. */
export default function Privacy() {
  const { t } = useI18n();
  const c = t.experience;
  useSeo({ title: `${c.privacyTitle} | re:set pilates`, desc: c.privacyIntro });
  return <div className="page tone-dark has-tabbar">
    <PageHead title={c.privacyTitle} />
    <div className="wrap wrap--narrow pbody stack gap-24 screen">
      {!siteConfig.policies.privacyPolicyApproved && <div className="notice stack gap-8" role="status">
        <b>{c.privacyStatus}</b><p className="small">{c.privacyIntro}</p>
      </div>}
      <ul className="privacy-facts stack gap-24">{c.privacyFacts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
      <p>{c.privacyQuestions} <a href={`mailto:${siteConfig.contact.email}`} dir="ltr">{siteConfig.contact.email}</a></p>
    </div>
  </div>;
}
