import type Phaser from 'phaser';
import { t, type PlainKey } from '../i18n';
import { gameStore } from '../systems/gameStore';
import { askOverMenu } from './ConfirmScene';

/**
 * Asks before spending money, then runs `buy`. With "Don't ask again" ticked
 * (or turned off in Settings) it runs `buy` straight away. Ticking it only
 * counts when the answer is yes.
 */
export function confirmPurchase(
  scene: Phaser.Scene,
  { name, cost }: { name: string; cost: number },
  buy: () => void,
  yesKey: PlainKey = 'purchase.buy',
): void {
  if (!gameStore.get().settings.confirmPurchases) {
    buy();
    return;
  }
  askOverMenu(
    scene,
    {
      title: t('purchase.title'),
      message: t('purchase.question', { name, cost }),
      yesLabel: t(yesKey),
      noLabel: t('purchase.cancel'),
      checkboxLabel: t('purchase.dontAsk'),
    },
    (dontAsk) => {
      if (dontAsk) {
        gameStore.update((state) => {
          state.settings.confirmPurchases = false;
        });
        gameStore.save();
      }
      buy();
    },
  );
}
