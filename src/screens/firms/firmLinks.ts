/** Yazılan numarayı arama bağlantısına çevirir; "/" ya da "," ile ayrılmış ikinci numara atlanır. */
export function telLink(tel: string): string {
  const first = tel.split(/[/,;]/)[0].trim();
  return `tel:${first.startsWith("+") ? "+" : ""}${first.replace(/\D/g, "")}`;
}

export function mapLink(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}
