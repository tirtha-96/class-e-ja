import { SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { useEffect } from 'react';
import { isNative } from '../native/plugin';

let dark = false;
let headerColor: string | undefined;

/** Whether the page really reaches under the status bar. Older WebViews start below it. */
function reachesTop(): boolean {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top)';
  document.body.append(probe);
  const inset = parseFloat(getComputedStyle(probe).paddingTop);
  probe.remove();
  return inset > 0;
}

function update(): void {
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', headerColor ?? (dark ? '#0c0a09' : '#fafaf9'));
  if (!isNative) return;
  const { Dark, Light } = SystemBarsStyle;
  const onColor = headerColor !== undefined && reachesTop();
  void SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: onColor || dark ? Dark : Light });
  void SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: dark ? Dark : Light });
}

export function setDark(value: boolean): void {
  dark = value;
  update();
}

/** Colors the status bar to match a header while the screen is open. */
export function useHeaderColor(color: string | undefined): void {
  useEffect(() => {
    headerColor = color;
    update();
    return () => {
      headerColor = undefined;
      update();
    };
  }, [color]);
}
