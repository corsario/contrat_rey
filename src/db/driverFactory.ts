import { Capacitor } from '@capacitor/core';
import { AndroidDriver } from './drivers/AndroidDriver';
import { WebDriver } from './drivers/WebDriver';
import { runMigrations } from './migrations';
import type { DatabaseDriver } from './types';

let dbInstance: DatabaseDriver | null = null;
let initPromise: Promise<DatabaseDriver> | null = null;

export async function getDatabase(): Promise<DatabaseDriver> {
  if (dbInstance) {
    return dbInstance;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const driver: DatabaseDriver = Capacitor.isNativePlatform()
      ? new AndroidDriver()
      : new WebDriver();

    await driver.initialize();
    await runMigrations(driver);
    dbInstance = driver;
    return driver;
  })();

  try {
    return await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}
