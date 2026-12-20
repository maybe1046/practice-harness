export function expireLater(expire: () => void): void {
  setTimeout(expire, 1000);
}
