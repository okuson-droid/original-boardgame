// 画面だけが使う数値である。ゲームロジックは読まないので、データ一式(GameData)と DATA_VERSION には含めない。
// rules.md 13章の表にない値であり、表に載せるかは設計側が決める(decisions.md I-034)。

export const SCREEN_CONSTANTS = {
  /** 設計フェイズの制限時間(秒)。rules.md 5.1.6。時間切れでも自動では終えず、表示だけにする(ui_design.md Q2)。 */
  designTimeLimitSeconds: 300,
} as const;
