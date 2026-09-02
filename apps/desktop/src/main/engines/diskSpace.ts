import { statfsSync } from "node:fs";

/**
 * ZAP writes its session DB and captured scan traffic to disk continuously
 * while a scan runs. Below this, a scan that starts clean can still run the
 * drive down mid-scan and trigger ZAP's own disk-space watchdog shutdown
 * (see zapProcessManager.wasZapKilledByDiskSpace) - so this is checked
 * before a scan starts, not just after one fails.
 */
export const MIN_FREE_DISK_MB = 1024;

export function getFreeDiskSpaceMb(pathOnDisk: string): number {
  const stats = statfsSync(pathOnDisk);
  return Math.floor((stats.bfree * stats.bsize) / (1024 * 1024));
}

export function checkDiskSpace(pathOnDisk: string): { ok: boolean; freeMb: number } {
  const freeMb = getFreeDiskSpaceMb(pathOnDisk);
  return { ok: freeMb >= MIN_FREE_DISK_MB, freeMb };
}
