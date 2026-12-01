// 記録のファイルの書き出しである。形は対話プレイのコマンドと同じ ReplayRecord(1行1項目の JSON)にする。
import type { ReplayRecord } from '../game';

export const recordFileName = (record: ReplayRecord): string => `bunki-${record.seed}-${record.moves.length}.json`;

export const downloadRecord = (record: ReplayRecord): void => {
  const blob = new Blob([`${JSON.stringify(record, null, 1)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = recordFileName(record);
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};
