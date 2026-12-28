import { Link } from "react-router-dom";
import { PageHead } from "./blocks";
import { useI18n } from "../lib/i18n";
import { useTrainer } from "../lib/trainerStore";
import { CLEARANCE_QUESTIONS } from "../lib/health";

export function HealthUnavailable({ back }: { back?: string | null }) {
  const { t, href } = useI18n();
  const c = t.experience;
  return <div className="page tone-dark has-tabbar">
    <PageHead title={t.health.title} app />
    <div className="wrap wrap--app pbody screen stack gap-24">
      <div className="card stack gap-16">
        <h2 className="display d-sm">{c.healthUnavailableTitle}</h2>
        <p>{c.healthUnavailableBody}</p>
        <Link className="btn btn--primary" to={href("contact")}>{c.healthContact}</Link>
        <Link className="btn btn--secondary" to={back ?? href("schedule")}>{t.common.back}</Link>
        <Link className="link small" to={href("privacy")}>{c.privacyLink}</Link>
      </div>
      <details className="card health-preview">
        <summary>{c.healthPreview}</summary>
        <p className="small muted">{c.healthPreviewNote}</p>
        <ul className="stack gap-16">{[...CLEARANCE_QUESTIONS, "pregnancy", "injury", "adult"].map((key) => <li key={key}>{t.health.q[key as keyof typeof t.health.q]}</li>)}</ul>
      </details>
    </div>
  </div>;
}

/** Preview only: no onboarding, health inputs, fabricated identity, or instructor-sharing promise. */
export function ProgressPreview() {
  const { t, href } = useI18n();
  const c = t.experience;
  const tr = useTrainer();
  const hasSaved = tr.stepsDone > 0 || tr.onboarded || Object.keys(tr.answers).length > 0;
  const downloadSaved = () => {
    const { answers, stepsDone, onboardedAt, goals, sessions, checkins, assessments, notes, reviews, pauses, consents } = tr;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ answers, stepsDone, onboardedAt, goals, sessions, checkins, assessments, notes, reviews, pauses, consents }, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "reset-progress-preview.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <div className="page tone-dark has-tabbar">
    <PageHead title={t.nav.progress} app />
    <div className="wrap wrap--app pbody screen stack gap-24">
      <div className="panel-ink stack gap-16">
        <span className="eyebrow">{c.progressLabel}</span>
        <h2 className="display d-md">{c.progressTitle}</h2>
        <p>{c.progressBody}</p>
        <ul className="ticks">{c.progressPoints.map((point) => <li key={point}>{point}</li>)}</ul>
        <Link to={href("schedule")} className="btn btn--primary">{t.common.seeSchedule}</Link>
      </div>
      {hasSaved && <div className="card stack gap-12">
        <p className="small">{c.progressSaved}</p>
        <button type="button" className="btn btn--secondary" onClick={downloadSaved}>{c.progressExport}</button>
      </div>}
      <Link to={href("privacy")} className="link small">{c.privacyLink}</Link>
    </div>
  </div>;
}
