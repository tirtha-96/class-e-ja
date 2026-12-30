import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { Button, Card, Page } from '../components/ui';
import { useFormat } from '../lib/format';
import { checkForUpdate, installUpdate, notesFor, useUpdate } from '../native/update';

export default function Update() {
  const { t } = useTranslation();
  const format = useFormat();
  const state = useUpdate();
  const notes = 'notes' in state ? notesFor(state.notes, t('update.whatsNew')) : '';

  useEffect(() => {
    if (useUpdate.getState().step === 'idle') void checkForUpdate();
  }, []);

  return (
    <Page title={t('update.title')} back="/settings">
      {state.current && (
        <p className="-mt-2 text-muted">
          {t('update.current', { version: format.num(state.current) })}
        </p>
      )}
      {(state.step === 'available' || state.step === 'downloading') && (
        <Card className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-bold">
              {t('update.available', { version: format.num(state.latest) })}
            </h2>
            {notes && (
              <p className="mt-2 max-h-48 overflow-y-auto text-sm whitespace-pre-line text-muted">
                {notes}
              </p>
            )}
          </div>
          {state.step === 'downloading' ? (
            <div
              role="progressbar"
              aria-valuenow={state.percent}
              aria-label={t('update.downloading')}
            >
              <p className="mb-2 font-medium">
                {t('update.downloading')}
                {state.percent >= 0 && ` ${format.num(state.percent)}%`}
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-line">
                <div
                  className="h-full bg-accent transition-[width] duration-200"
                  style={{ width: `${Math.max(state.percent, 4)}%` }}
                />
              </div>
            </div>
          ) : (
            <Button onClick={() => void installUpdate()}>
              <Icon name="download" />
              {t('update.install')}
            </Button>
          )}
          <p className="text-sm text-muted">{t('update.safe')}</p>
        </Card>
      )}
      {state.step === 'none' && (
        <Card className="flex items-center gap-3">
          <Icon name="check" className="size-6 text-link" />
          {t('update.none')}
        </Card>
      )}
      {state.step === 'error' && (
        <p role="alert" className="rounded-xl bg-amber-tint p-4 text-amber">
          {t('update.error')}
        </p>
      )}
      {state.step !== 'downloading' && (
        <Button
          variant="secondary"
          disabled={state.step === 'checking'}
          onClick={() => void checkForUpdate()}
        >
          {state.step === 'checking' ? t('update.checking') : t('update.check')}
        </Button>
      )}
    </Page>
  );
}
