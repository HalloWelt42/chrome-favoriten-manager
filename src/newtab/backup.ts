/** Sicherung der ganzen Sammlung als Datei; aus den Einstellungen im Browser und vom Telefon aus. */
import { appVersion, assetStore, repository } from '../app/services';
import { createBackup } from '../data/backup';
import { t } from '../i18n';
import { downloadText } from '../ui/download';
import { toasts } from '../ui/toasts.svelte';
import { app } from './state.svelte';

export async function saveBackupFile(): Promise<void> {
  try {
    await app.commitSettings();
    const backup = await createBackup(await repository.load(), assetStore, appVersion());
    downloadText(JSON.stringify(backup), `favgrid-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    toasts.show(t('toastBackupSaved'));
  } catch (error) {
    console.warn('[FavGrid]', error);
    toasts.error(t('errorGeneric'));
  }
}
