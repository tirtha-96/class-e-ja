import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Icon } from '../components/Icon';
import { RowFile } from '../components/rows';
import { Button, Card, Chips, Field, LinkButton, Page, TextArea } from '../components/ui';
import { useRoutine } from '../data/store';
import { useFormat } from '../lib/format';
import { ImageError, MAX_PAGES, prepareFile } from '../scan/images';
import {
  addScan,
  giveConsent,
  hasConsent,
  removeScan,
  retryScan,
  useScans,
  type ScanJob,
} from '../scan/queue';

function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

function Thumbnail({ image, onRemove }: { image: Blob; onRemove: () => void }) {
  const { t } = useTranslation();
  const url = useMemo(() => URL.createObjectURL(image), [image]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <li className="relative">
      <img src={url} alt="" className="aspect-square w-full rounded-2xl bg-line object-cover" />
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('scan.removePage')}
        className="absolute top-0 right-0 grid size-12 place-items-center"
      >
        <span className="grid size-8 place-items-center rounded-full bg-stone-900 text-white">
          <Icon name="close" className="size-4" />
        </span>
      </button>
    </li>
  );
}

function Consent({ onAccept, onCancel }: { onAccept: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t('consent.title')}</h2>
      <p>{t('consent.google')}</p>
      <p>{t('consent.reviewers')}</p>
      <p className="font-medium">{t('consent.advice')}</p>
      <Link to="/privacy" className="flex min-h-12 items-center text-link underline">
        {t('privacy.title')}
      </Link>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button className="flex-1" onClick={onAccept}>
          {t('consent.accept')}
        </Button>
      </div>
    </Card>
  );
}

function Job({ job, online }: { job: ScanJob; online: boolean }) {
  const { t } = useTranslation();
  const format = useFormat();
  const status =
    job.status === 'waiting'
      ? online
        ? t('scan.status.retrying')
        : t('scan.status.offline')
      : t(`scan.status.${job.status}`);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-3" role="status">
        {job.status === 'sending' ? (
          <span className="size-6 shrink-0 animate-spin rounded-full border-3 border-line border-t-link" />
        ) : (
          <Icon
            name={job.status === 'ready' ? 'check' : job.status === 'failed' ? 'alert' : 'scan'}
            className="size-6 text-link"
          />
        )}
        <span className="flex-1">
          <span className="block font-medium">{status}</span>
          <span className="line-clamp-2 text-sm text-muted">
            {job.text ||
              t('scan.pages', { n: format.num(job.images.length), count: job.images.length })}
          </span>
        </span>
      </div>
      {job.error && (
        <p className="text-sm text-amber">
          {t(
            job.error === 'no_routine' && job.text
              ? 'scanError.no_routine_text'
              : `scanError.${job.error}`,
          )}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => void removeScan(job.id)}>
          {t('scan.delete')}
        </Button>
        {job.status === 'ready' && (
          <LinkButton to={`/scan/${job.id}`} className="flex-1">
            {t('scan.review')}
          </LinkButton>
        )}
        {(job.status === 'failed' || (job.status === 'waiting' && online)) && (
          <Button className="flex-1" onClick={() => void retryScan(job.id)}>
            {t('common.retry')}
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function Scan() {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const online = useOnline();
  const { profile } = useRoutine();
  const jobs = useScans((state) => state.jobs);
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'photo' | 'text'>(params.has('text') ? 'text' : 'photo');
  const [text, setText] = useState('');
  const [images, setImages] = useState<Blob[]>([]);
  const [hints, setHints] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [asking, setAsking] = useState(false);
  const [sentId, setSentId] = useState<string>();

  // Go straight to the review when the scan that was just sent comes back.
  const sent = jobs.find((job) => job.id === sentId);
  useEffect(() => {
    if (sent?.status === 'ready') void navigate(`/scan/${sent.id}`);
  }, [sent, navigate]);

  const add = async (file: File) => {
    setBusy(true);
    setError(undefined);
    try {
      const pages = await prepareFile(file);
      if (images.length + pages.length > MAX_PAGES) setError('too_many_pages');
      else setImages([...images, ...pages]);
    } catch (problem) {
      setError(problem instanceof ImageError ? problem.code : 'unreadable_file');
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    setAsking(false);
    const { institutionType } = profile;
    const id = await addScan(
      mode === 'text'
        ? { images: [], text: text.trim(), institutionType, hints: '' }
        : { images, institutionType, hints: hints.trim() },
    );
    setSentId(id);
    setText('');
    setImages([]);
    setHints('');
  };

  const start = () => void hasConsent().then((given) => (given ? send() : setAsking(true)));

  return (
    <Page title={t('scan.title')} back="/">
      {jobs.map((job) => (
        <Job key={job.id} job={job} online={online} />
      ))}
      {asking ? (
        <Consent onCancel={() => setAsking(false)} onAccept={() => void giveConsent().then(send)} />
      ) : (
        <>
          <Chips
            hideLabel
            label={t('scan.mode')}
            options={(['photo', 'text'] as const).map((value) => ({
              value,
              label: t(`scan.modes.${value}`),
            }))}
            selected={[mode]}
            onToggle={setMode}
          />
          <p className="text-muted">{t(mode === 'text' ? 'scan.textIntro' : 'scan.text')}</p>
          {!online && (
            <p className="rounded-xl bg-amber-tint p-4 text-amber">
              {t(mode === 'text' ? 'scan.offlineHintText' : 'scan.offlineHint')}
            </p>
          )}
          {mode === 'text' && (
            <>
              <TextArea
                label={t('scan.textLabel')}
                placeholder={t('scan.textExample')}
                hint={t('scan.textHint')}
                maxLength={8000}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
              <Button disabled={!text.trim()} onClick={start}>
                {t('scan.startText')}
              </Button>
            </>
          )}
          {mode === 'photo' && error && (
            <p role="alert" className="rounded-xl bg-amber-tint p-4 text-amber">
              {t(`scanError.${error}`, { n: format.num(MAX_PAGES) })}
            </p>
          )}
          {mode === 'photo' && images.length > 0 && (
            <ul className="grid grid-cols-2 gap-2">
              {images.map((image, i) => (
                <Thumbnail
                  key={i}
                  image={image}
                  onRemove={() => setImages(images.filter((other) => other !== image))}
                />
              ))}
            </ul>
          )}
          {mode === 'photo' && images.length < MAX_PAGES && (
            <Card>
              <RowFile
                icon="scan"
                label={t(images.length > 0 ? 'scan.addPage' : 'scan.pick')}
                hint={busy ? t('scan.preparing') : t('scan.pickHint')}
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onFile={(file) => void add(file)}
              />
            </Card>
          )}
          {mode === 'photo' && images.length > 0 && (
            <>
              <Field
                label={t('scan.hints')}
                hint={t('scan.hintsHint')}
                value={hints}
                onChange={(event) => setHints(event.target.value)}
              />
              <Button disabled={busy} onClick={start}>
                {t('scan.start')}
              </Button>
            </>
          )}
        </>
      )}
    </Page>
  );
}
