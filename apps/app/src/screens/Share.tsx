import { encodeShare, exportRoutine, MAX_QR_PAYLOAD, shareLink } from '@class-e-ja/core';
import { toDataURL } from 'qrcode';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RowButton } from '../components/rows';
import { Button, Card, Empty, LinkButton, Page } from '../components/ui';
import { saveFile, shareOrigin, shareText } from '../data/files';
import { profileName } from '../data/profiles';
import { useRoutine } from '../data/store';
import { showToast } from '../lib/toast';

/** A file name every phone accepts. */
const fileName = (name: string) =>
  `${name.replace(/[\\/:*?"<>|.\s]+/g, '-').slice(0, 60) || 'routine'}.json`;

export default function Share() {
  const { t } = useTranslation();
  const { profile, courses, sessions } = useRoutine();
  const [code, setCode] = useState<{ payload: string; image: string | undefined }>();

  useEffect(() => {
    let active = true;
    void (async () => {
      const payload = await encodeShare({ profile, courses, sessions });
      const content = shareOrigin ? shareLink(shareOrigin, payload) : payload;
      const image =
        payload.length <= MAX_QR_PAYLOAD
          ? await toDataURL(content, { errorCorrectionLevel: 'L', margin: 2, width: 640 })
          : undefined;
      if (active) setCode({ payload, image });
    })();
    return () => {
      active = false;
    };
  }, [profile, courses, sessions]);

  if (sessions.length === 0) {
    return (
      <Page title={t('share.title')} back="/settings">
        <Empty icon="share" title={t('today.emptyTitle')} text={t('share.empty')}>
          <LinkButton to="/class/new">{t('class.add')}</LinkButton>
        </Empty>
      </Page>
    );
  }

  const send = async (origin: string, payload: string) => {
    const link = shareLink(origin, payload);
    if (await shareText(t('share.message', { name: profileName(t, profile) }), link)) return;
    await navigator.clipboard.writeText(link);
    showToast(t('share.copied'));
  };

  return (
    <Page title={t('share.title')} back="/settings">
      <p className="text-muted">{t('share.text')}</p>
      <Card className="flex flex-col items-center gap-3">
        {code?.image ? (
          <img
            src={code.image}
            alt={t('share.qr')}
            width="320"
            height="320"
            className="aspect-square w-full max-w-80 rounded-xl"
          />
        ) : (
          <div className="grid aspect-square w-full max-w-80 place-items-center text-center text-muted">
            {code && t('share.tooLong')}
          </div>
        )}
        <p className="text-center text-sm text-muted">{t('share.qrHint')}</p>
      </Card>
      {code && shareOrigin && (
        <Button onClick={() => void send(shareOrigin as string, code.payload)}>
          {t('share.link')}
        </Button>
      )}
      <Card>
        <RowButton
          icon="download"
          label={t('share.file')}
          hint={t('share.fileHint')}
          onClick={() =>
            void saveFile(fileName(profile.name), exportRoutine({ profile, courses, sessions }))
          }
        />
      </Card>
      <p className="px-1 text-sm text-muted">{t('share.privacy')}</p>
    </Page>
  );
}
