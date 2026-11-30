// 対話プレイのコマンドを Node で直接動かすための登録である。
// Node の型の除去(type stripping)で .ts を読み、拡張子のない相対 import に .ts を補う。
import { register } from 'node:module';

register('./resolve-ts.mjs', import.meta.url);
