import { SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { useEffect } from 'react';
import { ClassEJaNative, isNative } from '../native/plugin';

let dark = false;
let headerColor: string | undefined;

function update(): void {
  const page = dark ? '#0c0a09' : '#fafaf9';
  const top = headerColor ?? page;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', top);
  if (!isNative) return;
  const { Dark, Light } = SystemBarsStyle;
  const styles = [
    SystemBars.setStyle({
      bar: SystemBarType.StatusBar,
      style: headerColor || dark ? Dark : Light,
    }),
    SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: dark ? Dark : Light }),
  ];
  // Setting a style resets the background, so the colors come last.
  void Promise.all(styles).then(() => ClassEJaNative.setWindowColors({ top, bottom: page }));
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
