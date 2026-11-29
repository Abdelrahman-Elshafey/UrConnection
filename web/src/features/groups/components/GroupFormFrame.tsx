import type { FormEventHandler, ReactNode } from "react";
import { BackLink } from "../../../components/ui/BackLink";
import { Button } from "../../../components/ui/Button";
import { Notice } from "../../../components/ui/Notice";
import { PageHero } from "../../../components/ui/PageHero";
import { useT } from "../../../i18n/i18n";
import { pageTitle } from "../../../lib/pageTitle";

interface GroupFormFrameProps {
  tabTitle: string;
  heroLead: string;
  intro: string;
  /** Where "Cancel and Return" goes. */
  cancelTo: string;
  submitLabel: string;
  isPending: boolean;
  error?: string;
  /** Why the form can't be sent yet (e.g. unconfirmed email): shown on top, and submit is disabled. */
  blockedMessage?: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
}

/** The page around the create and edit forms: headline, back link, error, the form grid, submit. */
export default function GroupFormFrame({ tabTitle, heroLead, intro, cancelTo, submitLabel, isPending, error, blockedMessage, onSubmit, children }: GroupFormFrameProps) {
  const { t } = useT();
  return (
    <div className="min-h-screen w-full px-4 pb-16 pt-10">
      <title>{pageTitle(tabTitle)}</title>
      <div className="mx-auto flex max-w-7xl flex-col items-center">
        {/* In the form's own column, so the link lines up with the title and the fields. */}
        <div className="mb-6 w-full max-w-5xl">
          <BackLink to={cancelTo}>{t("groups.form.cancel")}</BackLink>
        </div>
        <PageHero lead={heroLead} accent={t("groups.form.heroAccent")} intro={intro} size="task" className="mb-10 w-full max-w-5xl" />

        {blockedMessage && <Notice className="mb-10 w-full max-w-5xl">{blockedMessage}</Notice>}
        {error && (
          <Notice tone="error" className="mb-10 w-full max-w-5xl">
            {error}
          </Notice>
        )}

        <form onSubmit={onSubmit} noValidate className="grid w-full max-w-5xl grid-cols-1 gap-x-16 gap-y-10 md:grid-cols-2">
          {children}
          <div className="pt-10 md:col-span-2">
            <Button type="submit" size="lg" block disabled={!!blockedMessage} loading={isPending}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
