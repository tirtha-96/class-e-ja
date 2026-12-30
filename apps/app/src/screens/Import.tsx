import {
  adoptRoutine,
  DataError,
  decodeShare,
  importRoutineFile,
  payloadFromLink,
  weekOrder,
  type SharedRoutine,
} from '@class-e-ja/core';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { Icon } from '../components/Icon';
import { RowButton, RowFile } from '../components/rows';
import { Button, Card, Field, Page, Skeleton } from '../components/ui';
import { profileName } from '../data/profiles';
import { activeProfile, apply, newId, removeProfileChanges, useApp } from '../data/store';
import { useFormat } from '../lib/format';
import { showToast } from '../lib/toast';

const QrScanner = lazy(() => import('../components/QrScanner'));

function Preview({ routine, onCancel }: { routine: SharedRoutine; onCancel: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const mine = useApp((state) => activeProfile(state.data));
  const { profile, courses, sessions } = routine;

  const save = async (replace: boolean) => {
    const target = replace ? mine : undefined;
    const adopted = adoptRoutine(routine, newId, new Date(), target);
    const undo = await apply({
      // Exams are personal and not part of a shared routine, so they stay.
      ...(target ? { remove: { ...removeProfileChanges(target.id, false), exams: [] } } : {}),
      put: {
        profiles: [adopted.profile],
        courses: adopted.courses,
        sessions: adopted.sessions,
      },
      settings: { activeProfileId: adopted.profile.id },
    });
    showToast(t('import.done'), mine ? undo : undefined);
    void navigate('/', { replace: true });
  };

  return (
    <>
      <Card>
        <h2 className="text-lg font-bold break-words">{profileName(t, profile)}</h2>
        <p className="text-muted">
          {[profile.institutionName, profile.section, profile.group, profile.shift]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <p className="mt-1 font-medium">
          {t('import.summary', {
            courses: format.num(courses.length),
            classes: format.num(sessions.length),
          })}
        </p>
      </Card>
      <Card className="flex flex-col gap-4">
        {weekOrder(profile.weekStartsOn).map((day) => {
          const classes = sessions
            .filter((session) => session.weekday === day)
            .sort((a, b) => a.start.localeCompare(b.start));
          if (classes.length === 0) return null;
          return (
            <section key={day}>
              <h3 className="font-bold">{t(`weekday.long.${day}`)}</h3>
              <ul className="mt-1 flex flex-col gap-1">
                {classes.map((session) => (
                  <li key={session.id} className="text-sm">
                    <span className="text-muted tabular-nums">
                      {format.range(session.start, session.end)}
                    </span>{' '}
                    {courses.find(({ id }) => id === session.courseId)?.title}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </Card>
      <div className="flex flex-col gap-2">
        <Button onClick={() => void save(false)}>
          <Icon name="plus" />
          {t(mine ? 'import.asNew' : 'import.use')}
        </Button>
        {mine && (
          <Button variant="secondary" className="py-2" onClick={() => void save(true)}>
            {t('import.replace', { name: profileName(t, mine) })}
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </>
  );
}

export default function Import() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [routine, setRoutine] = useState<SharedRoutine>();
  const [error, setError] = useState<string>();
  const [scanning, setScanning] = useState(false);
  const [link, setLink] = useState('');
  const [reading, setReading] = useState(hash.length > 1);

  const read = useCallback(async (source: () => Promise<SharedRoutine>) => {
    setScanning(false);
    setError(undefined);
    try {
      setRoutine(await source());
    } catch (problem) {
      setError(problem instanceof DataError ? problem.code : 'invalid_data');
    } finally {
      setReading(false);
    }
  }, []);
  const readLink = useCallback(
    (text: string) => read(() => decodeShare(payloadFromLink(text))),
    [read],
  );

  useEffect(() => {
    if (hash.length <= 1) return undefined;
    // Opening a second link while this screen is showing must replace the first.
    const timer = setTimeout(() => void readLink(hash));
    return () => clearTimeout(timer);
  }, [hash, readLink]);

  const readImage = (file: File) =>
    read(async () => {
      const { readCodeFromImage } = await import('../components/QrScanner');
      const code = await readCodeFromImage(file);
      if (!code) throw new DataError('invalid_data');
      return decodeShare(payloadFromLink(code));
    });

  if (reading) return <Skeleton />;
  return (
    <Page title={t('import.title')} back="/">
      {error && (
        <p role="alert" className="rounded-xl bg-amber-tint p-4 text-amber">
          {t(`dataError.${error}`)}
        </p>
      )}
      {routine ? (
        <Preview
          routine={routine}
          onCancel={() => {
            setRoutine(undefined);
            void navigate('/', { replace: true });
          }}
        />
      ) : (
        <>
          <p className="text-muted">{t('import.text')}</p>
          {scanning && (
            <Suspense fallback={null}>
              <QrScanner onCode={(text) => void readLink(text)} />
            </Suspense>
          )}
          <Card className="flex flex-col gap-4">
            {!scanning && (
              <RowButton icon="scan" label={t('import.scan')} onClick={() => setScanning(true)} />
            )}
            <RowFile
              icon="download"
              label={t('import.image')}
              accept="image/*"
              onFile={(file) => void readImage(file)}
            />
            <RowFile
              icon="courses"
              label={t('import.file')}
              accept=".json,application/json"
              onFile={(file) => void read(async () => importRoutineFile(await file.text()))}
            />
          </Card>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (link.trim()) void readLink(link);
            }}
          >
            <Field
              label={t('import.link')}
              // Share links are much longer than other fields allow.
              maxLength={40_000}
              value={link}
              onChange={(event) => setLink(event.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={!link.trim()}>
              {t('import.open')}
            </Button>
          </form>
        </>
      )}
    </Page>
  );
}
