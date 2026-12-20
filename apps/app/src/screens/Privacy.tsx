import { useTranslation } from 'react-i18next';
import { Card, Page } from '../components/ui';

const SECTIONS = ['device', 'scan', 'share', 'tracking', 'delete'] as const;

/** Kept inside the app, so it can also be read offline. */
export default function Privacy() {
  const { t } = useTranslation();
  return (
    <Page title={t('privacy.title')} back="/">
      {SECTIONS.map((section) => (
        <Card key={section}>
          <h2 className="font-bold">{t(`privacy.${section}.title`)}</h2>
          <p className="mt-1 text-muted">{t(`privacy.${section}.text`)}</p>
        </Card>
      ))}
    </Page>
  );
}
