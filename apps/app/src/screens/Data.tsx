import { createBackup, DataError, parseBackup, type AppData } from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Icon } from '../components/Icon';
import { RowButton, RowFile } from '../components/rows';
import { Button, Card, Page } from '../components/ui';
import { saveFile } from '../data/files';
import { deleteAllData, getData, restore } from '../data/store';
import { useFormat } from '../lib/format';
import { showToast } from '../lib/toast';
import { useScans } from '../scan/queue';

export default function Data() {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const [backup, setBackup] = useState<AppData>();
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);

  const save = () => {
    const now = new Date();
    return saveFile(
      `class-e-ja-backup-${now.toISOString().slice(0, 10)}.json`,
      createBackup(getData(), now),
    );
  };

  const open = async (file: File) => {
    setError(undefined);
    try {
      setBackup(parseBackup(await file.text()));
    } catch (problem) {
      setError(problem instanceof DataError ? problem.code : 'invalid_data');
    }
  };

  return (
    <Page title={t('data.title')} back="/settings">
      <p className="text-muted">{t('data.text')}</p>
      {error && (
        <p role="alert" className="rounded-xl bg-amber-tint p-4 text-amber">
          {t(`dataError.${error}`)}
        </p>
      )}
      <Card className="flex flex-col gap-4">
        <RowButton
          icon="download"
          label={t('data.backup')}
          hint={t('data.backupHint')}
          onClick={() => void save()}
        />
        <RowFile
          icon="share"
          label={t('data.restore')}
          hint={t('data.restoreHint')}
          accept=".json,application/json"
          onFile={(file) => void open(file)}
        />
      </Card>
      {backup && (
        <Card className="flex flex-col gap-3">
          <h2 className="font-bold">{t('data.restoreTitle')}</h2>
          <p>
            {t('data.restoreSummary', {
              routines: format.num(backup.profiles.length),
              classes: format.num(backup.sessions.length),
            })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setBackup(undefined)}>
              {t('common.cancel')}
            </Button>
            <Button
              className="flex-1"
              onClick={() =>
                void restore(backup).then(() => {
                  showToast(t('data.restored'));
                  void navigate('/', { replace: true });
                })
              }
            >
              {t('data.restoreConfirm')}
            </Button>
          </div>
        </Card>
      )}
      <Card className="flex flex-col gap-3">
        <h2 className="font-bold">{t('data.delete')}</h2>
        <p className="text-muted">{t('data.deleteText')}</p>
        {confirming ? (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() =>
                void deleteAllData().then(() => {
                  useScans.setState({ jobs: [] });
                  localStorage.clear();
                  void navigate('/welcome');
                })
              }
            >
              {t('data.deleteConfirm')}
            </Button>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirming(true)}>
            <Icon name="trash" />
            {t('data.delete')}
          </Button>
        )}
      </Card>
    </Page>
  );
}
