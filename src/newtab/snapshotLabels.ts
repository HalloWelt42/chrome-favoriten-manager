/** Anlass eines Sicherungsstands in Worten; eine Stelle für den Dialog im Browser und die Seite am Telefon. */
import type { SnapshotReason } from '../data/snapshots';
import { t, type MessageKey } from '../i18n';

const REASONS: Record<SnapshotReason, MessageKey> = {
  auto: 'snapshotAuto',
  migration: 'snapshotMigration',
  damaged: 'snapshotDamaged',
  'before-import': 'snapshotBeforeImport',
  'before-restore': 'snapshotBeforeRestore',
  'before-purge': 'snapshotBeforePurge',
  'before-reset': 'snapshotBeforeReset',
  'before-cleanup': 'snapshotBeforeCleanup',
  'before-sync': 'snapshotBeforeSync',
  manual: 'snapshotManual'
};

export const snapshotReason = (reason: SnapshotReason): string => t(REASONS[reason]);
